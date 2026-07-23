import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { json } from 'express';
import { AppModule } from './app.module';
import { loadConfig } from './infrastructure/config/configuration';

async function bootstrap(): Promise<void> {
  const config = loadConfig();

  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Structured JSON logging (pino) as the app logger.
  app.useLogger(app.get(Logger));

  // Trust one proxy hop (gateway) so client IP / rate limiting are accurate.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // Limit request body size (OWASP: guard against oversized payloads).
  app.use(json({ limit: '16kb' }));

  // Business routes under /api; /health stays at root for the compose probe.
  app.setGlobalPrefix('api', { exclude: ['health'] });

  // Strict input validation: strip unknown props, reject extras, coerce types.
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
