import { Inject, Injectable } from '@nestjs/common';
import {
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.provider';

/**
 * Readiness indicator for Redis, the store behind the edge rate limiter. If it
 * is down the gateway cannot enforce shared limits, so readiness reflects the
 * degraded state and orchestration can react. Downstream domain services are
 * intentionally NOT part of readiness: the gateway must stay up (and fail
 * individual routes gracefully) even when a downstream — e.g. ai-service — is
 * unavailable.
 */
@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const pong = await this.redis.ping();
      const isUp = pong === 'PONG';
      const result = this.getStatus(key, isUp);
      if (isUp) {
        return result;
      }
      throw new HealthCheckError('Redis ping failed', result);
    } catch (err) {
      throw new HealthCheckError(
        'Redis ping failed',
        this.getStatus(key, false, { message: (err as Error).message }),
      );
    }
  }
}
