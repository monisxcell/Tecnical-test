import { Inject, Injectable } from '@nestjs/common';
import {
  HealthCheckError,
  HealthIndicator,
  HealthIndicatorResult,
} from '@nestjs/terminus';
import { APP_CONFIG, AppConfig } from '../config/configuration';
import { FetchLike } from '../vector-store/qdrant-vector-store';

/** Token so the fetch implementation can be overridden in tests. */
export const QDRANT_FETCH = Symbol('QDRANT_FETCH');

/**
 * Readiness indicator for Qdrant, the vector store backing RAG retrieval. If it
 * is unreachable, retrieval cannot run, so readiness reflects the degraded state
 * and orchestration can react (architecture doc 5.4).
 */
@Injectable()
export class QdrantHealthIndicator extends HealthIndicator {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(QDRANT_FETCH) private readonly fetchFn: FetchLike,
  ) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const res = await this.fetchFn(`${this.config.qdrant.url}/readyz`, {
        method: 'GET',
      });
      const isUp = res.ok || res.status === 200;
      const result = this.getStatus(key, isUp);
      if (isUp) {
        return result;
      }
      throw new HealthCheckError('Qdrant not ready', result);
    } catch (err) {
      throw new HealthCheckError(
        'Qdrant not ready',
        this.getStatus(key, false, { message: (err as Error).message }),
      );
    }
  }
}
