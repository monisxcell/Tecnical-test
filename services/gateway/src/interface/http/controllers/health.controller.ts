import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { RedisHealthIndicator } from '../../../infrastructure/health/redis.health-indicator';

/**
 * Liveness/readiness endpoint (architecture doc 5.4). Compose's healthcheck hits
 * GET /health. The gateway is stateless and owns no domain database, so
 * readiness only reflects Redis (the rate-limit store). Downstream services are
 * deliberately excluded so the gateway stays available and degrades individual
 * routes rather than reporting itself unhealthy when a downstream is down.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly redis: RedisHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([() => this.redis.isHealthy('redis')]);
  }
}
