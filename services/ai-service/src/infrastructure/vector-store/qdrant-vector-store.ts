import { LoggerPort } from '../../application/ports/logger.port';
import {
  VectorMatch,
  VectorPoint,
  VectorStore,
} from '../../application/ports/vector-store.port';
import { VectorStoreUnavailableError } from '../../domain/errors/domain-error';

export type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

export interface QdrantConfig {
  url: string;
  collection: string;
  apiKey?: string;
  timeoutMs: number;
}

interface QdrantSearchResponse {
  result?: Array<{
    id: string | number;
    score: number;
    payload?: Record<string, unknown>;
  }>;
}

interface QdrantCollectionInfo {
  result?: {
    config?: {
      params?: {
        // Single unnamed vector configuration (as created by this adapter).
        vectors?: { size?: number; distance?: string };
      };
    };
  };
}

/**
 * Qdrant adapter over the REST API using `fetch` (no extra client dependency).
 * Implements the {@link VectorStore} port so the use cases never touch Qdrant
 * directly. `fetch` is injectable, making the adapter deterministically testable
 * without a running database. Cosine distance matches the L2-normalised
 * embeddings produced by the local model.
 */
export class QdrantVectorStore implements VectorStore {
  constructor(
    private readonly config: QdrantConfig,
    private readonly fetchFn: FetchLike = globalThis.fetch as unknown as FetchLike,
    private readonly logger?: LoggerPort,
  ) {}

  async ensureCollection(dimension: number): Promise<void> {
    const exists = await this.request(
      'GET',
      `/collections/${this.config.collection}`,
      undefined,
      [200, 404],
    );
    if (exists.status === 200) {
      // Collection already exists: verify its vector size matches the embedding
      // dimension, otherwise upserts/searches would fail or silently misbehave.
      const info = (await exists.json()) as QdrantCollectionInfo;
      const existingSize = info.result?.config?.params?.vectors?.size;
      if (typeof existingSize === 'number' && existingSize !== dimension) {
        throw new VectorStoreUnavailableError(
          `collection "${this.config.collection}" has dimension ${existingSize}, ` +
            `but the embedding model produces ${dimension}. ` +
            'Recreate the collection or align AI_EMBEDDING_DIM.',
        );
      }
      return;
    }
    await this.request('PUT', `/collections/${this.config.collection}`, {
      vectors: { size: dimension, distance: 'Cosine' },
    });
  }

  async upsert(points: VectorPoint[]): Promise<void> {
    if (points.length === 0) {
      return;
    }
    await this.request(
      'PUT',
      `/collections/${this.config.collection}/points?wait=true`,
      {
        points: points.map((p) => ({
          id: p.id,
          vector: p.vector,
          payload: p.payload,
        })),
      },
    );
  }

  async search(vector: number[], topK: number): Promise<VectorMatch[]> {
    const res = await this.request(
      'POST',
      `/collections/${this.config.collection}/points/search`,
      { vector, limit: topK, with_payload: true },
    );
    const body = (await res.json()) as QdrantSearchResponse;
    return (body.result ?? []).map((hit) => {
      const payload = hit.payload ?? {};
      return {
        id: String(hit.id),
        score: hit.score,
        payload: {
          text: String(payload.text ?? ''),
          source: String(payload.source ?? 'unknown'),
          ...payload,
        },
      };
    });
  }

  private async request(
    method: string,
    path: string,
    body?: unknown,
    okStatuses: number[] = [200],
  ): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.config.apiKey) {
      headers['api-key'] = this.config.apiKey;
    }
    try {
      const res = await this.fetchFn(`${this.config.url}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!okStatuses.includes(res.status)) {
        const detail = await res.text().catch(() => '');
        // Log the internal detail; return a generic message to the caller so
        // Qdrant internals never reach the client (B2).
        this.logger?.error('qdrant request failed', {
          method,
          path,
          status: res.status,
          detail,
        });
        throw new VectorStoreUnavailableError();
      }
      return res;
    } catch (err) {
      if (err instanceof VectorStoreUnavailableError) {
        throw err;
      }
      this.logger?.error('qdrant request error', {
        method,
        path,
        message: (err as Error).message,
      });
      throw new VectorStoreUnavailableError();
    } finally {
      clearTimeout(timer);
    }
  }
}
