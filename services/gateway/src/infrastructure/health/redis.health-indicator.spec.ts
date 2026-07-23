import { HealthCheckError } from '@nestjs/terminus';
import { RedisHealthIndicator } from './redis.health-indicator';

describe('RedisHealthIndicator', () => {
  it('reports up when Redis replies to ping', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const indicator = new RedisHealthIndicator(redis as never);

    const result = await indicator.isHealthy('redis');
    expect(result.redis.status).toBe('up');
  });

  it('throws when the ping does not return PONG', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('nope') };
    const indicator = new RedisHealthIndicator(redis as never);

    await expect(indicator.isHealthy('redis')).rejects.toBeInstanceOf(
      HealthCheckError,
    );
  });

  it('throws when the ping rejects', async () => {
    const redis = { ping: jest.fn().mockRejectedValue(new Error('down')) };
    const indicator = new RedisHealthIndicator(redis as never);

    await expect(indicator.isHealthy('redis')).rejects.toBeInstanceOf(
      HealthCheckError,
    );
  });
});
