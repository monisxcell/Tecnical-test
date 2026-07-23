import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks Postgres and Redis', async () => {
    const health = { check: jest.fn().mockResolvedValue({ status: 'ok' }) };
    const db = { pingCheck: jest.fn().mockResolvedValue({ postgres: { status: 'up' } }) };
    const redis = { isHealthy: jest.fn().mockResolvedValue({ redis: { status: 'up' } }) };
    const controller = new HealthController(
      health as never,
      db as never,
      redis as never,
    );

    const result = await controller.check();
    expect(result).toEqual({ status: 'ok' });
    expect(health.check).toHaveBeenCalledWith([
      expect.any(Function),
      expect.any(Function),
    ]);

    // Execute the indicator callbacks to cover them.
    const [pgFn, redisFn] = health.check.mock.calls[0][0];
    await pgFn();
    await redisFn();
    expect(db.pingCheck).toHaveBeenCalledWith('postgres');
    expect(redis.isHealthy).toHaveBeenCalledWith('redis');
  });
});
