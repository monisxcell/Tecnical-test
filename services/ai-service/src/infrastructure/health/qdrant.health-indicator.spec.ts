import { HealthCheckError } from '@nestjs/terminus';
import { AppConfig } from '../config/configuration';
import { FetchLike } from '../vector-store/qdrant-vector-store';
import { QdrantHealthIndicator } from './qdrant.health-indicator';

const config = { qdrant: { url: 'http://qdrant:6333' } } as AppConfig;

describe('QdrantHealthIndicator', () => {
  it('reports healthy when Qdrant is ready', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue({ ok: true, status: 200 }) as unknown as FetchLike;
    const indicator = new QdrantHealthIndicator(config, fetchFn);
    const result = await indicator.isHealthy('qdrant');
    expect(result.qdrant.status).toBe('up');
  });

  it('throws when Qdrant is not ready', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 503 }) as unknown as FetchLike;
    const indicator = new QdrantHealthIndicator(config, fetchFn);
    await expect(indicator.isHealthy('qdrant')).rejects.toThrow(HealthCheckError);
  });

  it('throws when the request fails outright', async () => {
    const fetchFn = jest
      .fn()
      .mockRejectedValue(new Error('down')) as unknown as FetchLike;
    const indicator = new QdrantHealthIndicator(config, fetchFn);
    await expect(indicator.isHealthy('qdrant')).rejects.toThrow(HealthCheckError);
  });
});
