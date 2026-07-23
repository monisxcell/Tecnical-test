import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { RedisHealthIndicator } from '../../../infrastructure/health/redis.health-indicator';

/**
 * Liveness/readiness endpoint (architecture doc 5.4). Compose's healthcheck
 * hits GET /health. Checks the two dependencies on the critical path:
 * PostgreSQL (credentials) and Redis (denylist / refresh-token store).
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
