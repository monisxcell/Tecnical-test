import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks Postgres and Redis readiness', async () => {
    const pingCheck = jest.fn().mockResolvedValue({ postgres: { status: 'up' } });
    const isHealthy = jest.fn().mockResolvedValue({ redis: { status: 'up' } });
    const check = jest.fn(async (indicators: Array<() => unknown>) => {
      indicators.forEach((fn) => fn());
      return { status: 'ok' };
    });
    const controller = new HealthController(
      { check } as any,
      { pingCheck } as any,
      { isHealthy } as any,
    );

    const result = await controller.check();
    expect(check).toHaveBeenCalled();
    expect(pingCheck).toHaveBeenCalledWith('postgres');
    expect(isHealthy).toHaveBeenCalledWith('redis');
    expect(result).toEqual({ status: 'ok' });
  });
});
