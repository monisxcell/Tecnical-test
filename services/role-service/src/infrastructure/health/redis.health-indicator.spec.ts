import { HealthCheckError } from '@nestjs/terminus';
import { RedisHealthIndicator } from './redis.health-indicator';

describe('RedisHealthIndicator', () => {
  it('reports up when Redis replies PONG', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const sut = new RedisHealthIndicator(redis as never);
    const result = await sut.isHealthy('redis');
    expect(result.redis.status).toBe('up');
  });

  it('throws when Redis does not reply PONG', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('nope') };
    const sut = new RedisHealthIndicator(redis as never);
    await expect(sut.isHealthy('redis')).rejects.toBeInstanceOf(
      HealthCheckError,
    );
  });

  it('throws when the ping rejects', async () => {
    const redis = { ping: jest.fn().mockRejectedValue(new Error('down')) };
    const sut = new RedisHealthIndicator(redis as never);
    await expect(sut.isHealthy('redis')).rejects.toBeInstanceOf(
      HealthCheckError,
    );
  });
});
