import { HealthCheckService } from '@nestjs/terminus';
import { QdrantHealthIndicator } from '../../../infrastructure/health/qdrant.health-indicator';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks Qdrant readiness', async () => {
    const health = {
      check: jest.fn().mockImplementation((indicators: Array<() => unknown>) => {
        indicators.forEach((fn) => fn());
        return Promise.resolve({ status: 'ok' });
      }),
    } as unknown as HealthCheckService;
    const qdrant = {
      isHealthy: jest.fn().mockResolvedValue({ qdrant: { status: 'up' } }),
    } as unknown as QdrantHealthIndicator;

    const controller = new HealthController(health, qdrant);
    const result = await controller.check();

    expect(result).toEqual({ status: 'ok' });
    expect(qdrant.isHealthy).toHaveBeenCalledWith('qdrant');
  });
});
