import { Injectable } from '@nestjs/common';
import {
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import { RabbitMqAuditConsumer } from '../messaging/rabbitmq-audit-consumer';

/**
 * Readiness indicator for the RabbitMQ consumer. Reflects whether the consumer
 * is connected and actively bound to the audit queue; if the broker is down the
 * service cannot ingest events, so readiness must fail (architecture doc 5.4).
 */
@Injectable()
export class RabbitMqHealthIndicator extends HealthIndicator {
  constructor(private readonly consumer: RabbitMqAuditConsumer) {
    super();
  }

  isHealthy(key: string): HealthIndicatorResult {
    const isUp = this.consumer.isConnected();
    const result = this.getStatus(key, isUp);
    if (isUp) {
      return result;
    }
    throw new HealthCheckError('RabbitMQ consumer is not connected', result);
  }
}
