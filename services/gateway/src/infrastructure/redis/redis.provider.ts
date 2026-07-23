import { Provider } from '@nestjs/common';
import Redis from 'ioredis';
import { APP_CONFIG, AppConfig } from '../config/configuration';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * Single shared ioredis connection. Redis is the ONLY datastore the gateway
 * touches (architecture doc 4.1): it backs the distributed rate limiter so the
 * edge limit is shared across gateway replicas. Registered as a provider so the
 * throttler storage and health indicator reuse one client, closed on shutdown.
 */
export const redisProvider: Provider = {
  provide: REDIS_CLIENT,
  inject: [APP_CONFIG],
  useFactory: (config: AppConfig): Redis => {
    return new Redis({
      host: config.redis.host,
      port: config.redis.port,
      lazyConnect: false,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
    });
  },
};
