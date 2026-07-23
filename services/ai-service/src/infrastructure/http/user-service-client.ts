import {
  CallerContext,
  UserDirectory,
  UserRecord,
} from '../../application/ports/user-directory.port';
import { UpstreamServiceError } from '../../domain/errors/domain-error';
import { FetchLike } from '../vector-store/qdrant-vector-store';

export interface UserServiceConfig {
  baseUrl: string;
  timeoutMs: number;
  /** How many users to request per page and how many pages to walk. */
  pageSize: number;
  maxPages: number;
}

interface ListUsersResponse {
  items?: unknown[];
  data?: unknown[];
  users?: unknown[];
}

/**
 * REST client for user-service implementing the {@link UserDirectory} port
 * (architecture doc 3.1: synchronous service-to-service call over the internal
 * `backend` network). The caller's bearer token and trace id are propagated so
 * user-service enforces its own authorization and the request stays correlated.
 * A timeout bounds the call (architecture doc 5.4). `fetch` is injectable for
 * deterministic tests.
 */
export class UserServiceClient implements UserDirectory {
  constructor(
    private readonly config: UserServiceConfig,
    private readonly fetchFn: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}

  async listUsers(caller: CallerContext): Promise<UserRecord[]> {
    const users: UserRecord[] = [];
    for (let page = 1; page <= this.config.maxPages; page += 1) {
      const batch = await this.fetchPage(caller, page);
      users.push(...batch);
      if (batch.length < this.config.pageSize) {
        break;
      }
    }
    return users;
  }

  private async fetchPage(
    caller: CallerContext,
    page: number,
  ): Promise<UserRecord[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    const headers: Record<string, string> = {
      authorization: `Bearer ${caller.bearerToken}`,
      accept: 'application/json',
    };
    if (caller.traceId) {
      headers['x-request-id'] = caller.traceId;
    }
    const url = `${this.config.baseUrl}/api/users?page=${page}&pageSize=${this.config.pageSize}`;
    try {
      const res = await this.fetchFn(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new UpstreamServiceError(
          'user-service',
          `list users -> ${res.status}`,
        );
      }
      const body = (await res.json()) as ListUsersResponse | unknown[];
      return this.normalise(body);
    } catch (err) {
      if (err instanceof UpstreamServiceError) {
        throw err;
      }
      throw new UpstreamServiceError('user-service', (err as Error).message);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Accepts either a bare array or a paginated envelope from user-service. */
  private normalise(body: ListUsersResponse | unknown[]): UserRecord[] {
    const rows: unknown[] = Array.isArray(body)
      ? body
      : body.items ?? body.data ?? body.users ?? [];
    return rows.map((row) => {
      const u = row as Record<string, unknown>;
      return {
        id: String(u.id ?? ''),
        email: String(u.email ?? ''),
        name: String(u.name ?? ''),
        active: u.active !== false,
        createdAt: u.createdAt ? String(u.createdAt) : undefined,
      };
    });
  }
}
