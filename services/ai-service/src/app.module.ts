import { randomUUID } from 'crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule } from '@nestjs/throttler';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';

import { EmbeddingModel } from './application/ports/embedding-model.port';
import { LlmClient } from './application/ports/llm-client.port';
import { LoggerPort } from './application/ports/logger.port';
import { MetricsRecorder } from './application/ports/metrics-recorder.port';
import { Clock, IdGenerator } from './application/ports/support.port';
import { TokenVerifier } from './application/ports/token-verifier.port';
import { UserDirectory } from './application/ports/user-directory.port';
import { VectorStore } from './application/ports/vector-store.port';
import {
  CLOCK,
  EMBEDDING_MODEL,
  ID_GENERATOR,
  LLM_CLIENT,
  LOGGER,
  METRICS_RECORDER,
  TOKEN_VERIFIER,
  USER_DIRECTORY,
  VECTOR_STORE,
} from './application/ports/tokens';
import { GenerateUserReportUseCase } from './application/use-cases/generate-user-report.use-case';
import { GetMetricsUseCase } from './application/use-cases/get-metrics.use-case';
import { IngestDocumentsUseCase } from './application/use-cases/ingest-documents.use-case';
import { QueryAgentUseCase } from './application/use-cases/query-agent.use-case';
import { VerifyAccessTokenUseCase } from './application/use-cases/verify-access-token.use-case';

import {
  APP_CONFIG,
  AppConfig,
  loadConfig,
} from './infrastructure/config/configuration';
import { XenovaEmbeddingModel } from './infrastructure/embeddings/xenova-embedding-model';
import {
  QDRANT_FETCH,
  QdrantHealthIndicator,
} from './infrastructure/health/qdrant.health-indicator';
import { UserServiceClient } from './infrastructure/http/user-service-client';
import { createAnthropicMessageFn } from './infrastructure/llm/anthropic-client.factory';
import { ClaudeLlmClient } from './infrastructure/llm/claude-llm-client';
import { NestLoggerAdapter } from './infrastructure/logging/nest-logger.adapter';
import { InMemoryMetricsRecorder } from './infrastructure/metrics/in-memory-metrics-recorder';
import { JwtTokenVerifier } from './infrastructure/security/jwt-token-verifier';
import {
  SystemClock,
  UuidGenerator,
} from './infrastructure/security/support.adapters';
import { QdrantVectorStore } from './infrastructure/vector-store/qdrant-vector-store';

import { AiController } from './interface/http/controllers/ai.controller';
import { HealthController } from './interface/http/controllers/health.controller';
import { DomainExceptionFilter } from './interface/http/filters/domain-exception.filter';
import { IngestRolesGuard } from './interface/http/guards/ingest-roles.guard';
import { JwtAuthGuard } from './interface/http/guards/jwt-auth.guard';

const config = loadConfig();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.nodeEnv === 'production' ? 'info' : 'debug',
        genReqId: (req: IncomingMessage) =>
          (req.headers['x-request-id'] as string) ?? randomUUID(),
        customProps: (req: IncomingMessage) => ({
          traceId: (req as IncomingMessage & { id?: string }).id,
        }),
        redact: {
          // Never let the caller's token or the API key surface in logs.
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
        name: 'default',
        ttl: config.throttle.ttlSeconds * 1000, // ms
        limit: config.throttle.limit,
      },
      {
        // Stricter, dedicated limiter scoped to /ingest (see AiController).
        name: 'ingest',
        ttl: config.ingestThrottle.ttlSeconds * 1000, // ms
        limit: config.ingestThrottle.limit,
      },
    ]),
    TerminusModule,
  ],
  controllers: [AiController, HealthController],
  providers: [
    { provide: APP_CONFIG, useValue: config },

    // Use cases: plain framework-free classes wired via factories so the
    // application layer stays 100% decoupled from NestJS (architecture doc 4.2).
    {
      provide: VerifyAccessTokenUseCase,
      useFactory: (verifier: TokenVerifier) =>
        new VerifyAccessTokenUseCase(verifier),
      inject: [TOKEN_VERIFIER],
    },
    {
      provide: IngestDocumentsUseCase,
      useFactory: (
        embeddings: EmbeddingModel,
        vectors: VectorStore,
        ids: IdGenerator,
        logger: LoggerPort,
        cfg: AppConfig,
      ) =>
        new IngestDocumentsUseCase(embeddings, vectors, ids, logger, {
          collection: cfg.qdrant.collection,
          chunkSize: cfg.rag.chunkSize,
          chunkOverlap: cfg.rag.chunkOverlap,
          maxDocuments: cfg.rag.maxDocuments,
          maxChunksPerRequest: cfg.rag.maxChunksPerRequest,
        }),
      inject: [EMBEDDING_MODEL, VECTOR_STORE, ID_GENERATOR, LOGGER, APP_CONFIG],
    },
    {
      provide: QueryAgentUseCase,
      useFactory: (
        embeddings: EmbeddingModel,
        vectors: VectorStore,
        llm: LlmClient,
        metrics: MetricsRecorder,
        clock: Clock,
        logger: LoggerPort,
        cfg: AppConfig,
      ) =>
        new QueryAgentUseCase(embeddings, vectors, llm, metrics, clock, logger, {
          topK: cfg.rag.topK,
          minScore: cfg.rag.minScore,
          maxContextChars: cfg.rag.maxContextChars,
          maxTokens: cfg.anthropic.maxTokens,
          maxQueryChars: cfg.rag.maxQueryChars,
          model: cfg.anthropic.model,
          costRates: {
            inputPerMillionUsd: cfg.cost.inputPerMillionUsd,
            outputPerMillionUsd: cfg.cost.outputPerMillionUsd,
          },
        }),
      inject: [
        EMBEDDING_MODEL,
        VECTOR_STORE,
        LLM_CLIENT,
        METRICS_RECORDER,
        CLOCK,
        LOGGER,
        APP_CONFIG,
      ],
    },
    {
      provide: GenerateUserReportUseCase,
      useFactory: (
        users: UserDirectory,
        llm: LlmClient,
        metrics: MetricsRecorder,
        clock: Clock,
        logger: LoggerPort,
        cfg: AppConfig,
      ) =>
        new GenerateUserReportUseCase(users, llm, metrics, clock, logger, {
          maxTokens: cfg.anthropic.maxTokens,
          model: cfg.anthropic.model,
          maxUsers: cfg.rag.maxUsers,
          costRates: {
            inputPerMillionUsd: cfg.cost.inputPerMillionUsd,
            outputPerMillionUsd: cfg.cost.outputPerMillionUsd,
          },
        }),
      inject: [USER_DIRECTORY, LLM_CLIENT, METRICS_RECORDER, CLOCK, LOGGER, APP_CONFIG],
    },
    {
      provide: GetMetricsUseCase,
      useFactory: (metrics: MetricsRecorder) => new GetMetricsUseCase(metrics),
      inject: [METRICS_RECORDER],
    },

    // Adapters bound to application ports (dependency inversion)
    { provide: LOGGER, useClass: NestLoggerAdapter },
    { provide: CLOCK, useClass: SystemClock },
    { provide: ID_GENERATOR, useClass: UuidGenerator },
    { provide: METRICS_RECORDER, useClass: InMemoryMetricsRecorder },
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
    {
      provide: EMBEDDING_MODEL,
      useFactory: (cfg: AppConfig) =>
        new XenovaEmbeddingModel(cfg.embeddings.model, cfg.embeddings.dimension),
      inject: [APP_CONFIG],
    },
    {
      provide: VECTOR_STORE,
      useFactory: (cfg: AppConfig, logger: LoggerPort) =>
        new QdrantVectorStore(
          {
            url: cfg.qdrant.url,
            collection: cfg.qdrant.collection,
            apiKey: cfg.qdrant.apiKey,
            // Vector search must stay well within the request budget.
            timeoutMs: 5000,
          },
          // Use the adapter's default (global fetch) for the transport.
          undefined,
          logger,
        ),
      inject: [APP_CONFIG, LOGGER],
    },
    {
      provide: LLM_CLIENT,
      useFactory: (cfg: AppConfig) =>
        new ClaudeLlmClient(
          {
            model: cfg.anthropic.model,
            maxRetries: cfg.anthropic.maxRetries,
            retryBackoffMs: cfg.anthropic.retryBackoffMs,
          },
          {
            createMessage: createAnthropicMessageFn({
              apiKey: cfg.anthropic.apiKey,
              timeoutMs: cfg.anthropic.timeoutMs,
            }),
          },
        ),
      inject: [APP_CONFIG],
    },
    {
      provide: USER_DIRECTORY,
      useFactory: (cfg: AppConfig) =>
        new UserServiceClient({
          baseUrl: cfg.userService.baseUrl,
          timeoutMs: cfg.userService.timeoutMs,
          pageSize: 100,
          maxPages: Math.max(1, Math.ceil(cfg.rag.maxUsers / 100)),
        }),
      inject: [APP_CONFIG],
    },

    // Fetch used by the Qdrant health indicator (injectable for tests).
    {
      provide: QDRANT_FETCH,
      useValue: globalThis.fetch?.bind(globalThis),
    },
    QdrantHealthIndicator,

    // Guards / filters
    JwtAuthGuard,
    IngestRolesGuard,
    { provide: APP_FILTER, useClass: DomainExceptionFilter },
  ],
})
export class AppModule {}
