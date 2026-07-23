import { randomUUID } from 'crypto';
import { ExecutionContext, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { Request } from 'express';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';
import Redis from 'ioredis';

import { CircuitBreakerRegistry } from './application/ports/circuit-breaker.port';
import { HttpClient } from './application/ports/http-client.port';
import { LoggerPort } from './application/ports/logger.port';
import { TokenVerifier } from './application/ports/token-verifier.port';
import {
  CIRCUIT_BREAKER_REGISTRY,
  HTTP_CLIENT,
  LOGGER,
  TOKEN_VERIFIER,
} from './application/ports/tokens';
import { AggregateUserUseCase } from './application/use-cases/aggregate-user.use-case';
import { ProxyRequestUseCase } from './application/use-cases/proxy-request.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';

import { CoreModule } from './core.module';

import {
  APP_CONFIG,
  AppConfig,
  loadConfig,
} from './infrastructure/config/configuration';
import { RedisHealthIndicator } from './infrastructure/health/redis.health-indicator';
import { FetchHttpClient } from './infrastructure/http/fetch-http-client';
import { OpossumCircuitBreakerRegistry } from './infrastructure/http/opossum-circuit-breaker';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { RedisThrottlerStorage } from './infrastructure/redis/redis-throttler.storage';
import { REDIS_CLIENT } from './infrastructure/redis/redis.provider';
import { JwtTokenVerifier } from './infrastructure/security/jwt-token-verifier';

import { BffController } from './interface/http/controllers/bff.controller';
import { HealthController } from './interface/http/controllers/health.controller';
import { ProxyController } from './interface/http/controllers/proxy.controller';
import { GatewayExceptionFilter } from './interface/http/filters/gateway-exception.filter';
import { EdgeAuthGuard } from './interface/http/guards/edge-auth.guard';
import { EdgeThrottlerGuard } from './interface/http/guards/edge-throttler.guard';
import { normalizePath } from './interface/http/routing/normalize-path';

const config = loadConfig();

/** True when the request path is NOT under `prefix` (used to scope a throttler). */
function pathIsNotUnder(context: ExecutionContext, prefix: string): boolean {
  const req = context.switchToHttp().getRequest<Request>();
  const path = normalizePath(req.originalUrl ?? req.url);
  return !(path === prefix || path.startsWith(`${prefix}/`));
}

@Module({
  imports: [
    CoreModule,
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.nodeEnv === 'production' ? 'info' : 'debug',
        // The gateway is the trust boundary: always mint a fresh correlation id
        // at the edge rather than honoring a spoofable client `x-request-id`.
        // This id is what `traceIdOf` reuses and forwards downstream.
        genReqId: () => randomUUID(),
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
    // Redis-backed rate limiting so the edge limit is shared across gateway
    // replicas (architecture doc 5.3). Returns 429 + Retry-After on breach.
    // A global default bucket plus stricter, path-scoped buckets for the
    // sensitive auth endpoints (brute force) and the costly AI endpoints.
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG, REDIS_CLIENT],
      useFactory: (cfg: AppConfig, redis: Redis) => ({
        throttlers: [
          {
            name: 'default',
            ttl: cfg.throttle.ttlSeconds * 1000, // ms
            limit: cfg.throttle.limit,
          },
          {
            name: 'auth',
            ttl: cfg.throttle.authTtlSeconds * 1000,
            limit: cfg.throttle.authLimit,
            skipIf: (context: ExecutionContext) =>
              pathIsNotUnder(context, '/api/auth'),
          },
          {
            name: 'ai',
            ttl: cfg.throttle.aiTtlSeconds * 1000,
            limit: cfg.throttle.aiLimit,
            skipIf: (context: ExecutionContext) =>
              pathIsNotUnder(context, '/api/ai'),
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    TerminusModule,
  ],
  controllers: [
    HealthController,
    // BFF must precede the catch-all proxy so /api/bff/* is served locally.
    BffController,
    ProxyController,
  ],
  providers: [
    // APP_CONFIG and REDIS_CLIENT are provided globally by CoreModule so they
    // can also be injected by the async ThrottlerModule options factory above.

    // Use cases: framework-free classes wired via factories so the application
    // layer stays fully decoupled from NestJS (architecture doc 4.2).
    {
      provide: VerifyAccessTokenUseCase,
      useFactory: (verifier: TokenVerifier) =>
        new VerifyAccessTokenUseCase(verifier),
      inject: [TOKEN_VERIFIER],
    },
    {
      provide: ProxyRequestUseCase,
      useFactory: (
        http: HttpClient,
        breakers: CircuitBreakerRegistry,
        logger: LoggerPort,
        cfg: AppConfig,
      ) =>
        new ProxyRequestUseCase(
          http,
          breakers,
          logger,
          undefined,
          cfg.http.retryableStatuses,
        ),
      inject: [HTTP_CLIENT, CIRCUIT_BREAKER_REGISTRY, LOGGER, APP_CONFIG],
    },
    {
      provide: AggregateUserUseCase,
      useFactory: (
        proxy: ProxyRequestUseCase,
        cfg: AppConfig,
        logger: LoggerPort,
      ) =>
        new AggregateUserUseCase(
          proxy,
          {
            userBaseUrl: cfg.services.user,
            roleBaseUrl: cfg.services.role,
            timeoutMs: cfg.http.timeoutMs,
            retries: cfg.http.retries,
            retryBackoffMs: cfg.http.retryBackoffMs,
          },
          logger,
        ),
      inject: [ProxyRequestUseCase, APP_CONFIG, LOGGER],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: LOGGER, useClass: NestLoggerAdapter },
    { provide: HTTP_CLIENT, useFactory: () => new FetchHttpClient() },
    {
      provide: CIRCUIT_BREAKER_REGISTRY,
      useFactory: (cfg: AppConfig) =>
        new OpossumCircuitBreakerRegistry({
          timeoutMs: cfg.breaker.timeoutMs,
          errorThresholdPercentage: cfg.breaker.errorThresholdPercentage,
          resetTimeoutMs: cfg.breaker.resetTimeoutMs,
          volumeThreshold: cfg.breaker.volumeThreshold,
        }),
      inject: [APP_CONFIG],
    },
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
    RedisHealthIndicator,

    // Guards (order: rate limit first, then edge auth) and centralized errors.
    { provide: APP_GUARD, useClass: EdgeThrottlerGuard },
    { provide: APP_GUARD, useClass: EdgeAuthGuard },
    { provide: APP_FILTER, useClass: GatewayExceptionFilter },
  ],
})
export class AppModule {}
