import { randomUUID } from 'crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';

import { AuditRepository } from './application/ports/audit-repository.port';
import { LoggerPort } from './application/ports/logger.port';
import { Clock } from './application/ports/support.port';
import { TokenVerifier } from './application/ports/token-verifier.port';
import {
  AUDIT_REPOSITORY,
  CLOCK,
  LOGGER,
  TOKEN_VERIFIER,
} from './application/ports/tokens';
import { ConsumeMessageUseCase } from './application/use-cases/consume-message.use-case';
import { GetAuditRecordUseCase } from './application/use-cases/get-audit-record.use-case';
import { IngestEventUseCase } from './application/use-cases/ingest-event.use-case';
import { ListAuditRecordsUseCase } from './application/use-cases/list-audit-records.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';

import { APP_CONFIG, AppConfig, loadConfig } from './infrastructure/config/configuration';
import { RabbitMqHealthIndicator } from './infrastructure/health/rabbitmq.health-indicator';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { RabbitMqAuditConsumer } from './infrastructure/messaging/rabbitmq-audit-consumer';
import { MongooseAuditRepository } from './infrastructure/persistence/mongoose-audit.repository';
import {
  AuditRecordSchema,
  AUDIT_MODEL,
} from './infrastructure/persistence/audit-record.schema';
import { JwtTokenVerifier } from './infrastructure/security/jwt-token-verifier';
import { SystemClock } from './infrastructure/security/support.adapters';

import { AuditController } from './interface/http/controllers/audit.controller';
import { HealthController } from './interface/http/controllers/health.controller';
import { DomainExceptionFilter } from './interface/http/filters/domain-exception.filter';
import { AuditReaderGuard } from './interface/http/guards/audit-reader.guard';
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
    MongooseModule.forRoot(config.mongoUri),
    MongooseModule.forFeature([
      { name: AUDIT_MODEL, schema: AuditRecordSchema },
    ]),
    TerminusModule,
  ],
  controllers: [AuditController, HealthController],
  providers: [
    // Configuration
    { provide: APP_CONFIG, useValue: config },

    // Use cases: plain framework-free classes wired here via factories so the
    // application layer stays 100% decoupled from NestJS (architecture doc 4.2).
    {
      provide: IngestEventUseCase,
      useFactory: (
        repo: AuditRepository,
        clock: Clock,
        logger: LoggerPort,
        cfg: AppConfig,
      ) =>
        new IngestEventUseCase(repo, clock, logger, cfg.consumer.maxPayloadDepth),
      inject: [AUDIT_REPOSITORY, CLOCK, LOGGER, APP_CONFIG],
    },
    {
      provide: ConsumeMessageUseCase,
      useFactory: (ingest: IngestEventUseCase, logger: LoggerPort, cfg: AppConfig) =>
        new ConsumeMessageUseCase(
          ingest,
          logger,
          cfg.consumer.maxRetries,
          cfg.consumer.maxMessageBytes,
        ),
      inject: [IngestEventUseCase, LOGGER, APP_CONFIG],
    },
    {
      provide: ListAuditRecordsUseCase,
      useFactory: (repo: AuditRepository) => new ListAuditRecordsUseCase(repo),
      inject: [AUDIT_REPOSITORY],
    },
    {
      provide: GetAuditRecordUseCase,
      useFactory: (repo: AuditRepository) => new GetAuditRecordUseCase(repo),
      inject: [AUDIT_REPOSITORY],
    },
    {
      provide: VerifyAccessTokenUseCase,
      useFactory: (verifier: TokenVerifier) =>
        new VerifyAccessTokenUseCase(verifier),
      inject: [TOKEN_VERIFIER],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: AUDIT_REPOSITORY, useClass: MongooseAuditRepository },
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
    RabbitMqAuditConsumer,
    RabbitMqHealthIndicator,

    // Guards / filters
    JwtAuthGuard,
    AuditReaderGuard,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
