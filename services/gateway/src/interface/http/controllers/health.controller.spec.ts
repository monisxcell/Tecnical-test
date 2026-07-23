import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks Redis readiness', async () => {
    const health = { check: jest.fn().mockResolvedValue({ status: 'ok' }) };
    const redis = {
      isHealthy: jest.fn().mockResolvedValue({ redis: { status: 'up' } }),
    };
    const controller = new HealthController(health as never, redis as never);

    const result = await controller.check();
    expect(result).toEqual({ status: 'ok' });

    const [redisFn] = health.check.mock.calls[0][0];
    await redisFn();
    expect(redis.isHealthy).toHaveBeenCalledWith('redis');
  });
});
