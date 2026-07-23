import { randomUUID } from 'crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';

import { EventPublisher } from './application/ports/event-publisher.port';
import { LoggerPort } from './application/ports/logger.port';
import { TokenVerifier } from './application/ports/token-verifier.port';
import { Clock, IdGenerator } from './application/ports/support.port';
import { UserCache } from './application/ports/user-cache.port';
import { UserRepository } from './application/ports/user-repository.port';
import {
  CLOCK,
  EVENT_PUBLISHER,
  ID_GENERATOR,
  LOGGER,
  TOKEN_VERIFIER,
  USER_CACHE,
  USER_REPOSITORY,
} from './application/ports/tokens';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case';
import { DeleteUserUseCase } from './application/use-cases/delete-user.use-case';
import { ProvisionUserUseCase } from './application/use-cases/provision-user.use-case';
import { GetUserUseCase } from './application/use-cases/get-user.use-case';
import { ListUsersUseCase } from './application/use-cases/list-users.use-case';
import { UpdateUserUseCase } from './application/use-cases/update-user.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';

import { RedisUserCache } from './infrastructure/cache/redis-user-cache';
import { redisProvider } from './infrastructure/cache/redis.provider';
import { APP_CONFIG, AppConfig, loadConfig } from './infrastructure/config/configuration';
import { RedisHealthIndicator } from './infrastructure/health/redis.health-indicator';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { RabbitMqEventPublisher } from './infrastructure/messaging/rabbitmq-event-publisher';
import { RabbitMqProvisioningConsumer } from './infrastructure/messaging/rabbitmq-provisioning-consumer';
import { TypeOrmUserRepository } from './infrastructure/persistence/typeorm-user.repository';
import { UserOrmEntity } from './infrastructure/persistence/user.orm-entity';
import { JwtTokenVerifier } from './infrastructure/security/jwt-token-verifier';
import {
  SystemClock,
  UuidGenerator,
} from './infrastructure/security/support.adapters';

import { HealthController } from './interface/http/controllers/health.controller';
import { UserController } from './interface/http/controllers/user.controller';
import { DomainExceptionFilter } from './interface/http/filters/domain-exception.filter';
import { AdminGuard } from './interface/http/guards/admin.guard';
import { JwtAuthGuard } from './interface/http/guards/jwt-auth.guard';
import { OwnershipOrAdminGuard } from './interface/http/guards/ownership-or-admin.guard';

const config = loadConfig();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.nodeEnv === 'production' ? 'info' : 'debug',
        // Correlate every log line with a request id (traceId).
        genReqId: (req: IncomingMessage) =>
          (req.headers['x-request-id'] as string) ?? randomUUID(),
        customProps: (req: IncomingMessage) => ({
          traceId: (req as IncomingMessage & { id?: string }).id,
        }),
        redact: {
          paths: ['req.headers.authorization', 'req.headers.cookie'],
          remove: true,
        },
        serializers: {
          req: (req: { method: string; url: string; id: string }) => ({
            method: req.method,
            url: req.url,
            id: req.id,
          }),
        },
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: config.throttle.ttlSeconds * 1000, // ms
        limit: config.throttle.limit,
      },
    ]),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: config.postgres.host,
      port: config.postgres.port,
      username: config.postgres.user,
      password: config.postgres.password,
      database: config.postgres.database,
      entities: [UserOrmEntity],
      synchronize: config.postgres.synchronize,
    }),
    TypeOrmModule.forFeature([UserOrmEntity]),
    TerminusModule,
  ],
  controllers: [UserController, HealthController],
  providers: [
    // Configuration
    { provide: APP_CONFIG, useValue: config },

    // Use cases: plain framework-free classes wired here via factories so the
    // application layer stays 100% decoupled from NestJS (architecture doc 4.2).
    {
      provide: CreateUserUseCase,
      useFactory: (
        users: UserRepository,
        cache: UserCache,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new CreateUserUseCase(users, cache, events, ids, clock, logger),
      inject: [USER_REPOSITORY, USER_CACHE, EVENT_PUBLISHER, ID_GENERATOR, CLOCK, LOGGER],
    },
    {
      provide: GetUserUseCase,
      useFactory: (
        users: UserRepository,
        cache: UserCache,
        logger: LoggerPort,
      ) => new GetUserUseCase(users, cache, logger),
      inject: [USER_REPOSITORY, USER_CACHE, LOGGER],
    },
    {
      provide: ListUsersUseCase,
      useFactory: (users: UserRepository) => new ListUsersUseCase(users),
      inject: [USER_REPOSITORY],
    },
    {
      provide: UpdateUserUseCase,
      useFactory: (
        users: UserRepository,
        cache: UserCache,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new UpdateUserUseCase(users, cache, events, ids, clock, logger),
      inject: [USER_REPOSITORY, USER_CACHE, EVENT_PUBLISHER, ID_GENERATOR, CLOCK, LOGGER],
    },
    {
      provide: DeleteUserUseCase,
      useFactory: (
        users: UserRepository,
        cache: UserCache,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new DeleteUserUseCase(users, cache, events, ids, clock, logger),
      inject: [USER_REPOSITORY, USER_CACHE, EVENT_PUBLISHER, ID_GENERATOR, CLOCK, LOGGER],
    },
    {
      provide: VerifyAccessTokenUseCase,
      useFactory: (verifier: TokenVerifier) =>
        new VerifyAccessTokenUseCase(verifier),
      inject: [TOKEN_VERIFIER],
    },
    {
      // Provisioning use case: reacts to auth.credential.registered by creating
      // the profile via CreateUserUseCase (idempotent). Framework-free.
      provide: ProvisionUserUseCase,
      useFactory: (createUser: CreateUserUseCase, logger: LoggerPort) =>
        new ProvisionUserUseCase(createUser, logger),
      inject: [CreateUserUseCase, LOGGER],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: USER_REPOSITORY, useClass: TypeOrmUserRepository },
    { provide: USER_CACHE, useClass: RedisUserCache },
    { provide: EVENT_PUBLISHER, useClass: RabbitMqEventPublisher },
    { provide: ID_GENERATOR, useClass: UuidGenerator },
    { provide: CLOCK, useClass: SystemClock },
    { provide: LOGGER, useClass: NestLoggerAdapter },
    {
      provide: TOKEN_VERIFIER,
      useFactory: (cfg: AppConfig) =>
        new JwtTokenVerifier({
          algorithm: cfg.jwt.algorithm,
          secret: cfg.jwt.secret,
          publicKey: cfg.jwt.publicKey,
          issuer: cfg.jwt.issuer,
          audience: cfg.jwt.audience,
        }),
      inject: [APP_CONFIG],
    },

    // Infrastructure providers
    redisProvider,
    RedisHealthIndicator,
    // RabbitMQ consumer that provisions profiles from auth.credential.registered.
    RabbitMqProvisioningConsumer,

    // Guards / filters
    JwtAuthGuard,
    AdminGuard,
    OwnershipOrAdminGuard,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
