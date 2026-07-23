import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks postgres and redis indicators', async () => {
    const health = { check: jest.fn().mockResolvedValue({ status: 'ok' }) };
    const db = { pingCheck: jest.fn() };
    const redis = { isHealthy: jest.fn() };
    const controller = new HealthController(
      health as never,
      db as never,
      redis as never,
    );

    await controller.check();
    expect(health.check).toHaveBeenCalledTimes(1);
    const indicators = health.check.mock.calls[0][0];
    await Promise.all(indicators.map((fn: () => unknown) => fn()));
    expect(db.pingCheck).toHaveBeenCalledWith('postgres');
    expect(redis.isHealthy).toHaveBeenCalledWith('redis');
  });
});
