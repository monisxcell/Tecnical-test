import { randomUUID } from 'crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';

import { AuthConfig } from './application/ports/auth-config.port';
import { CredentialRepository } from './application/ports/credential-repository.port';
import { EventPublisher } from './application/ports/event-publisher.port';
import { LoggerPort } from './application/ports/logger.port';
import { PasswordHasher } from './application/ports/password-hasher.port';
import { RefreshTokenStore } from './application/ports/refresh-token-store.port';
import { RolesProvider } from './application/ports/roles-provider.port';
import { TokenDenylist } from './application/ports/token-denylist.port';
import { TokenSigner } from './application/ports/token-signer.port';
import { Clock, IdGenerator } from './application/ports/support.port';
import {
  AUTH_CONFIG,
  CLOCK,
  CREDENTIAL_REPOSITORY,
  EVENT_PUBLISHER,
  ID_GENERATOR,
  LOGGER,
  PASSWORD_HASHER,
  REFRESH_TOKEN_STORE,
  ROLES_PROVIDER,
  TOKEN_DENYLIST,
  TOKEN_SIGNER,
} from './application/ports/tokens';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { RefreshTokenUseCase } from './application/use-cases/refresh-token.use-case';
import { RegisterUseCase } from './application/use-cases/register.use-case';
import { ValidateTokenUseCase } from './application/use-cases/validate-token.use-case';

import { RedisRefreshTokenStore } from './infrastructure/cache/redis-refresh-token-store';
import { RedisTokenDenylist } from './infrastructure/cache/redis-token-denylist';
import { redisProvider } from './infrastructure/cache/redis.provider';
import { APP_CONFIG, AppConfig, loadConfig } from './infrastructure/config/configuration';
import { RedisHealthIndicator } from './infrastructure/health/redis.health-indicator';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { HttpRolesProvider } from './infrastructure/http/http-roles-provider';
import { RabbitMqEventPublisher } from './infrastructure/messaging/rabbitmq-event-publisher';
import { CredentialOrmEntity } from './infrastructure/persistence/credential.orm-entity';
import { TypeOrmCredentialRepository } from './infrastructure/persistence/typeorm-credential.repository';
import { Argon2PasswordHasher } from './infrastructure/security/argon2-password-hasher';
import { JwtTokenSigner } from './infrastructure/security/jwt-token-signer';
import {
  SystemClock,
  UuidGenerator,
} from './infrastructure/security/support.adapters';

import { AuthController } from './interface/http/controllers/auth.controller';
import { HealthController } from './interface/http/controllers/health.controller';
import { DomainExceptionFilter } from './interface/http/filters/domain-exception.filter';
import { AccessTokenGuard } from './interface/http/guards/access-token.guard';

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
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.body.password',
            'req.body.refreshToken',
          ],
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
      entities: [CredentialOrmEntity],
      synchronize: config.postgres.synchronize,
    }),
    TypeOrmModule.forFeature([CredentialOrmEntity]),
    TerminusModule,
  ],
  controllers: [AuthController, HealthController],
  providers: [
    // Configuration
    { provide: APP_CONFIG, useValue: config },
    {
      provide: AUTH_CONFIG,
      useFactory: (cfg: AppConfig): AuthConfig => ({
        accessTtlSeconds: cfg.jwt.accessTtlSeconds,
        refreshTtlSeconds: cfg.jwt.refreshTtlSeconds,
      }),
      inject: [APP_CONFIG],
    },

    // Use cases: plain framework-free classes wired here via factories so the
    // application layer stays 100% decoupled from NestJS (architecture doc 4.2).
    {
      provide: RegisterUseCase,
      useFactory: (
        credentials: CredentialRepository,
        hasher: PasswordHasher,
        events: EventPublisher,
        ids: IdGenerator,
        clock: Clock,
        logger: LoggerPort,
      ) => new RegisterUseCase(credentials, hasher, events, ids, clock, logger),
      inject: [
        CREDENTIAL_REPOSITORY,
        PASSWORD_HASHER,
        EVENT_PUBLISHER,
        ID_GENERATOR,
        CLOCK,
        LOGGER,
      ],
    },
    {
      provide: LoginUseCase,
      useFactory: (
        credentials: CredentialRepository,
        hasher: PasswordHasher,
        signer: TokenSigner,
        refreshStore: RefreshTokenStore,
        events: EventPublisher,
        roles: RolesProvider,
        ids: IdGenerator,
        clock: Clock,
        cfg: AuthConfig,
        logger: LoggerPort,
      ) =>
        new LoginUseCase(
          credentials,
          hasher,
          signer,
          refreshStore,
          events,
          roles,
          ids,
          clock,
          cfg,
          logger,
        ),
      inject: [
        CREDENTIAL_REPOSITORY,
        PASSWORD_HASHER,
        TOKEN_SIGNER,
        REFRESH_TOKEN_STORE,
        EVENT_PUBLISHER,
        ROLES_PROVIDER,
        ID_GENERATOR,
        CLOCK,
        AUTH_CONFIG,
        LOGGER,
      ],
    },
    {
      provide: RefreshTokenUseCase,
      useFactory: (
        signer: TokenSigner,
        refreshStore: RefreshTokenStore,
        denylist: TokenDenylist,
        events: EventPublisher,
        roles: RolesProvider,
        ids: IdGenerator,
        clock: Clock,
        cfg: AuthConfig,
        logger: LoggerPort,
      ) =>
        new RefreshTokenUseCase(
          signer,
          refreshStore,
          denylist,
          events,
          roles,
          ids,
          clock,
          cfg,
          logger,
        ),
      inject: [
        TOKEN_SIGNER,
        REFRESH_TOKEN_STORE,
        TOKEN_DENYLIST,
        EVENT_PUBLISHER,
        ROLES_PROVIDER,
        ID_GENERATOR,
        CLOCK,
        AUTH_CONFIG,
        LOGGER,
      ],
    },
    {
      provide: LogoutUseCase,
      useFactory: (
        signer: TokenSigner,
        denylist: TokenDenylist,
        refreshStore: RefreshTokenStore,
        clock: Clock,
      ) => new LogoutUseCase(signer, denylist, refreshStore, clock),
      inject: [TOKEN_SIGNER, TOKEN_DENYLIST, REFRESH_TOKEN_STORE, CLOCK],
    },
    {
      provide: ValidateTokenUseCase,
      useFactory: (signer: TokenSigner, denylist: TokenDenylist) =>
        new ValidateTokenUseCase(signer, denylist),
      inject: [TOKEN_SIGNER, TOKEN_DENYLIST],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: CREDENTIAL_REPOSITORY, useClass: TypeOrmCredentialRepository },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: TOKEN_DENYLIST, useClass: RedisTokenDenylist },
    { provide: REFRESH_TOKEN_STORE, useClass: RedisRefreshTokenStore },
    { provide: EVENT_PUBLISHER, useClass: RabbitMqEventPublisher },
    {
      // Constructed via factory so the default (global fetch) fetch impl is used
      // instead of Nest trying to resolve the optional second constructor arg.
      provide: ROLES_PROVIDER,
      useFactory: (cfg: AppConfig) => new HttpRolesProvider(cfg),
      inject: [APP_CONFIG],
    },
    { provide: ID_GENERATOR, useClass: UuidGenerator },
    { provide: CLOCK, useClass: SystemClock },
    { provide: LOGGER, useClass: NestLoggerAdapter },
    {
      provide: TOKEN_SIGNER,
      useFactory: (cfg: AppConfig) =>
        new JwtTokenSigner({
          algorithm: cfg.jwt.algorithm,
          secret: cfg.jwt.secret,
          issuer: cfg.jwt.issuer,
          audience: cfg.jwt.audience,
        }),
      inject: [APP_CONFIG],
    },

    // Infrastructure providers
    redisProvider,
    RedisHealthIndicator,

    // Guards / filters
    AccessTokenGuard,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
