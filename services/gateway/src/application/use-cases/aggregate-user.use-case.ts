import {
  RouteNotFoundError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';
import { UpstreamResponse } from '../ports/http-client.port';
import { LoggerPort } from '../ports/logger.port';
import { ProxyRequestUseCase } from './proxy-request.use-case';

export interface AggregateUserConfig {
  userBaseUrl: string;
  roleBaseUrl: string;
  timeoutMs: number;
  retries: number;
  retryBackoffMs: number;
}

/**
 * BFF view of a user: the profile from user-service plus the roles assigned in
 * role-service, composed in a single response for the SPA (architecture doc
 * 2.4). Tolerates partial failure: the profile is the primary resource, while
 * roles are best-effort. If role-service is unavailable the view is returned
 * with `roles: null` and `degraded: true` instead of failing the whole request.
 */
export interface AggregatedUser {
  user: unknown;
  roles: unknown | null;
  degraded: boolean;
  /** Human-readable notes about which parts could not be resolved. */
  warnings: string[];
}

export class AggregateUserUseCase {
  constructor(
    private readonly proxy: ProxyRequestUseCase,
    private readonly config: AggregateUserConfig,
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    userId: string,
    headers: Record<string, string>,
  ): Promise<AggregatedUser> {
    const [userOutcome, rolesOutcome] = await Promise.allSettled([
      this.proxy.execute({
        service: 'user',
        method: 'GET',
        url: `${this.config.userBaseUrl}/api/users/${encodeURIComponent(userId)}`,
        headers,
        timeoutMs: this.config.timeoutMs,
        retries: this.config.retries,
        retryBackoffMs: this.config.retryBackoffMs,
      }),
      this.proxy.execute({
        service: 'role',
        method: 'GET',
        url: `${this.config.roleBaseUrl}/api/users/${encodeURIComponent(userId)}/roles`,
        headers,
        timeoutMs: this.config.timeoutMs,
        retries: this.config.retries,
        retryBackoffMs: this.config.retryBackoffMs,
      }),
    ]);

    const warnings: string[] = [];

    // The profile is mandatory for this view.
    if (userOutcome.status === 'rejected') {
      this.logger.error('BFF aggregation failed: user-service unreachable', {
        userId,
      });
      throw new UpstreamUnavailableError('user');
    }
    const userResponse = userOutcome.value;
    if (userResponse.status === 404) {
      throw new RouteNotFoundError(`/api/users/${userId}`);
    }
    if (userResponse.status >= 400) {
      throw new UpstreamUnavailableError(
        'user',
        `unexpected status ${userResponse.status}`,
      );
    }
    const user = this.parse(userResponse, 'user', warnings);

    // Roles are best-effort; degrade gracefully on any problem.
    let roles: unknown | null = null;
    let degraded = false;
    if (rolesOutcome.status === 'rejected') {
      degraded = true;
      warnings.push('roles unavailable: role-service did not respond');
      this.logger.warn('BFF aggregation degraded: roles unavailable', {
        userId,
      });
    } else if (rolesOutcome.value.status >= 400) {
      degraded = true;
      warnings.push(
        `roles unavailable: role-service returned ${rolesOutcome.value.status}`,
      );
    } else {
      roles = this.parse(rolesOutcome.value, 'roles', warnings);
      if (roles === null) {
        degraded = true;
      }
    }

    return { user, roles, degraded, warnings };
  }

  private parse(
    response: UpstreamResponse,
    label: string,
    warnings: string[],
  ): unknown | null {
    try {
      const text = response.body.toString('utf8');
      return text.length > 0 ? JSON.parse(text) : null;
    } catch {
      warnings.push(`${label} payload could not be parsed`);
      return null;
    }
  }
}
