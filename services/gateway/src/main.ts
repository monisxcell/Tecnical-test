import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { json } from 'express';
import { Request } from 'express';
import { AppModule } from './app.module';
import { loadConfig } from './infrastructure/config/configuration';

async function bootstrap(): Promise<void> {
  const config = loadConfig();

  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Structured JSON logging (pino) as the app logger.
  app.useLogger(app.get(Logger));

  // Trust one proxy hop so client IP / rate limiting are accurate at the edge.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // CORS for the SPA origin (single browser-facing entry point).
  app.enableCors({
    origin: config.cors.origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
  });

  // Parse JSON and stash the raw body so the proxy can forward it verbatim.
  // Limit request body size (OWASP: guard against oversized payloads).
  app.use(
    json({
      limit: '64kb',
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );

  // Strict input validation for the routes that define DTOs (BFF params, etc.).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.enableShutdownHooks();

  await app.listen(config.port, '0.0.0.0');
}

void bootstrap();
