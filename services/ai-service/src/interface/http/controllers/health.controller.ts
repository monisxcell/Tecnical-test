import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { QdrantHealthIndicator } from '../../../infrastructure/health/qdrant.health-indicator';

/**
 * Liveness/readiness endpoint (architecture doc 5.4). Compose's healthcheck hits
 * GET /health. Checks Qdrant, the vector store RAG retrieval depends on.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly qdrant: QdrantHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([() => this.qdrant.isHealthy('qdrant')]);
  }
}
