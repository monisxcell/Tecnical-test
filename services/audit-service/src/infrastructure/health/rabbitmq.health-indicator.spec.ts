import { HealthCheckError } from '@nestjs/terminus';
import { RabbitMqAuditConsumer } from '../messaging/rabbitmq-audit-consumer';
import { RabbitMqHealthIndicator } from './rabbitmq.health-indicator';

describe('RabbitMqHealthIndicator', () => {
  it('reports up when the consumer is connected', () => {
    const consumer = { isConnected: () => true } as RabbitMqAuditConsumer;
    const indicator = new RabbitMqHealthIndicator(consumer);
    const result = indicator.isHealthy('rabbitmq');
    expect(result.rabbitmq.status).toBe('up');
  });

  it('throws when the consumer is disconnected (readiness fails)', () => {
    const consumer = { isConnected: () => false } as RabbitMqAuditConsumer;
    const indicator = new RabbitMqHealthIndicator(consumer);
    expect(() => indicator.isHealthy('rabbitmq')).toThrow(HealthCheckError);
  });
});
