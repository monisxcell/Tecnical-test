import { randomUUID } from 'crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';

import { AssignmentRepository } from './application/ports/assignment-repository.port';
import { EventPublisher } from './application/ports/event-publisher.port';
import { LoggerPort } from './application/ports/logger.port';
import { RoleRepository } from './application/ports/role-repository.port';
import { Clock, IdGenerator } from './application/ports/support.port';
import { TokenVerifier } from './application/ports/token-verifier.port';
import { UserRolesCache } from './application/ports/user-roles-cache.port';
import {
  ASSIGNMENT_REPOSITORY,
  CLOCK,
  EVENT_PUBLISHER,
  ID_GENERATOR,
  LOGGER,
  ROLE_REPOSITORY,
  TOKEN_VERIFIER,
  USER_ROLES_CACHE,
} from './application/ports/tokens';
import { AssignRoleUseCase } from './application/use-cases/assign-role.use-case';
import { CreateRoleUseCase } from './application/use-cases/create-role.use-case';
import { DeleteRoleUseCase } from './application/use-cases/delete-role.use-case';
import { GetRoleUseCase } from './application/use-cases/get-role.use-case';
import { ListRolesUseCase } from './application/use-cases/list-roles.use-case';
import { ListUserRolesUseCase } from './application/use-cases/list-user-roles.use-case';
import { RevokeRoleUseCase } from './application/use-cases/revoke-role.use-case';
import { UpdateRoleUseCase } from './application/use-cases/update-role.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';

import { redisProvider } from './infrastructure/cache/redis.provider';
import { RedisUserRolesCache } from './infrastructure/cache/redis-user-roles-cache';
import { APP_CONFIG, AppConfig, loadConfig } from './infrastructure/config/configuration';
import { RedisHealthIndicator } from './infrastructure/health/redis.health-indicator';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { RabbitMqEventPublisher } from './infrastructure/messaging/rabbitmq-event-publisher';
import { TypeOrmAssignmentRepository } from './infrastructure/persistence/typeorm-assignment.repository';
import { TypeOrmRoleRepository } from './infrastructure/persistence/typeorm-role.repository';
import { RoleOrmEntity } from './infrastructure/persistence/role.orm-entity';
import { UserRoleAssignmentOrmEntity } from './infrastructure/persistence/user-role-assignment.orm-entity';
import { JwtTokenVerifier } from './infrastructure/security/jwt-token-verifier';
import {
  SystemClock,
  UuidGenerator,
} from './infrastructure/security/support.adapters';

import { HealthController } from './interface/http/controllers/health.controller';
import { InternalUserRolesController } from './interface/http/controllers/internal-user-roles.controller';
import { RoleController } from './interface/http/controllers/role.controller';
import { UserRolesController } from './interface/http/controllers/user-roles.controller';
import { DomainExceptionFilter } from './interface/http/filters/domain-exception.filter';
import { AdminGuard } from './interface/http/guards/admin.guard';
import { InternalApiKeyGuard } from './interface/http/guards/internal-api-key.guard';
import { JwtAuthGuard } from './interface/http/guards/jwt-auth.guard';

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
      entities: [RoleOrmEntity, UserRoleAssignmentOrmEntity],
      synchronize: config.postgres.synchronize,
    }),
    TypeOrmModule.forFeature([RoleOrmEntity, UserRoleAssignmentOrmEntity]),
    TerminusModule,
  ],
  controllers: [
    RoleController,
    UserRolesController,
    InternalUserRolesController,
    HealthController,
  ],
  providers: [
    // Configuration
    { provide: APP_CONFIG, useValue: config },

    // Use cases: plain framework-free classes wired here via factories so the
    // application layer stays 100% decoupled from NestJS (architecture doc 4.2).
    {
      provide: CreateRoleUseCase,
      useFactory: (
        roles: RoleRepository,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new CreateRoleUseCase(roles, events, ids, clock, logger),
      inject: [ROLE_REPOSITORY, EVENT_PUBLISHER, ID_GENERATOR, CLOCK, LOGGER],
    },
    {
      provide: GetRoleUseCase,
      useFactory: (roles: RoleRepository) => new GetRoleUseCase(roles),
      inject: [ROLE_REPOSITORY],
    },
    {
      provide: ListRolesUseCase,
      useFactory: (roles: RoleRepository) => new ListRolesUseCase(roles),
      inject: [ROLE_REPOSITORY],
    },
    {
      provide: UpdateRoleUseCase,
      useFactory: (
        roles: RoleRepository,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new UpdateRoleUseCase(roles, events, ids, clock, logger),
      inject: [ROLE_REPOSITORY, EVENT_PUBLISHER, ID_GENERATOR, CLOCK, LOGGER],
    },
    {
      provide: DeleteRoleUseCase,
      useFactory: (
        roles: RoleRepository,
        assignments: AssignmentRepository,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) =>
        new DeleteRoleUseCase(roles, assignments, events, ids, clock, logger),
      inject: [
        ROLE_REPOSITORY,
        ASSIGNMENT_REPOSITORY,
        EVENT_PUBLISHER,
        ID_GENERATOR,
        CLOCK,
        LOGGER,
      ],
    },
    {
      provide: AssignRoleUseCase,
      useFactory: (
        roles: RoleRepository,
        assignments: AssignmentRepository,
        cache: UserRolesCache,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) =>
        new AssignRoleUseCase(
          roles,
          assignments,
          cache,
          events,
          ids,
          clock,
          logger,
        ),
      inject: [
        ROLE_REPOSITORY,
        ASSIGNMENT_REPOSITORY,
        USER_ROLES_CACHE,
        EVENT_PUBLISHER,
        ID_GENERATOR,
        CLOCK,
        LOGGER,
      ],
    },
    {
      provide: RevokeRoleUseCase,
      useFactory: (
        roles: RoleRepository,
        assignments: AssignmentRepository,
        cache: UserRolesCache,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) =>
        new RevokeRoleUseCase(
          roles,
          assignments,
          cache,
          events,
          ids,
          clock,
          logger,
        ),
      inject: [
        ROLE_REPOSITORY,
        ASSIGNMENT_REPOSITORY,
        USER_ROLES_CACHE,
        EVENT_PUBLISHER,
        ID_GENERATOR,
        CLOCK,
        LOGGER,
      ],
    },
    {
      provide: ListUserRolesUseCase,
      useFactory: (
        roles: RoleRepository,
        assignments: AssignmentRepository,
        cache: UserRolesCache,
        logger: LoggerPort,
      ) => new ListUserRolesUseCase(roles, assignments, cache, logger),
      inject: [ROLE_REPOSITORY, ASSIGNMENT_REPOSITORY, USER_ROLES_CACHE, LOGGER],
    },
    {
      provide: VerifyAccessTokenUseCase,
      useFactory: (verifier: TokenVerifier) =>
        new VerifyAccessTokenUseCase(verifier),
      inject: [TOKEN_VERIFIER],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: ROLE_REPOSITORY, useClass: TypeOrmRoleRepository },
    { provide: ASSIGNMENT_REPOSITORY, useClass: TypeOrmAssignmentRepository },
    { provide: USER_ROLES_CACHE, useClass: RedisUserRolesCache },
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

    // Guards / filters
    JwtAuthGuard,
    AdminGuard,
    InternalApiKeyGuard,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
