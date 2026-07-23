import { Inject, Injectable, Logger } from '@nestjs/common';
import { RolesProvider } from '../../application/ports/roles-provider.port';
import { APP_CONFIG, AppConfig } from '../config/configuration';

/** Minimal fetch surface, so the adapter is unit-testable without a live HTTP stack. */
export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    signal: AbortSignal;
  },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

interface InternalRolesResponse {
  userId: string;
  roles: string[];
}

/**
 * REST client for role-service's internal service-to-service endpoint
 * `GET /internal/users/:userId/roles`, authenticated with a shared secret
 * (`x-internal-api-key`). Enforces a short timeout via `AbortController` so a
 * slow authorization service never stalls token issuance (architecture doc
 * 5.4). Transport/parse failures throw; the caller (login/refresh) degrades to
 * an empty role set.
 */
@Injectable()
export class HttpRolesProvider implements RolesProvider {
  private readonly logger = new Logger(HttpRolesProvider.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}

  async getRolesForUser(userId: string): Promise<string[]> {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      this.config.roleService.timeoutMs,
    );
    try {
      const url = `${this.config.roleService.url}/internal/users/${encodeURIComponent(
        userId,
      )}/roles`;
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          'x-internal-api-key': this.config.roleService.internalApiKey,
          accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`role-service responded ${response.status}`);
      }

      const body = (await response.json()) as InternalRolesResponse;
      const roles = body?.roles;
      if (!Array.isArray(roles)) {
        throw new Error('malformed roles response');
      }
      return roles.filter((r): r is string => typeof r === 'string');
    } finally {
      clearTimeout(timer);
    }
  }
}
