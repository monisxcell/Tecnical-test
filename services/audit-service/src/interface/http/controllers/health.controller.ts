import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  MongooseHealthIndicator,
} from '@nestjs/terminus';
import { RabbitMqHealthIndicator } from '../../../infrastructure/health/rabbitmq.health-indicator';

/**
 * Liveness/readiness endpoint (architecture doc 5.4). Compose's healthcheck hits
 * GET /health. Checks the two dependencies the service relies on: MongoDB (the
 * audit store) and the RabbitMQ consumer (the event ingest path).
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly mongo: MongooseHealthIndicator,
    private readonly rabbitmq: RabbitMqHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.mongo.pingCheck('mongodb'),
      () => this.rabbitmq.isHealthy('rabbitmq'),
    ]);
  }
}
