import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { RedisHealthIndicator } from '../../../infrastructure/health/redis.health-indicator';

/**
 * Liveness/readiness endpoint (architecture doc 5.4). Compose's healthcheck
 * hits GET /health. Checks the two dependencies the service relies on:
 * PostgreSQL (roles/assignments, source of truth) and Redis (cache-aside layer).
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly redis: RedisHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('postgres'),
      () => this.redis.isHealthy('redis'),
    ]);
  }
}
