import { ServiceUrls } from '../../../infrastructure/config/configuration';

export type DownstreamService = keyof ServiceUrls; // 'auth' | 'user' | 'role' | 'audit' | 'ai'

export interface ResolvedRoute {
  service: DownstreamService;
  /** Base URL of the target service (no trailing path). */
  baseUrl: string;
}

/**
 * Ordered path → service matchers. Order matters: the more specific
 * `users/:id/roles` rule (owned by role-service) must win over the generic
 * `users` rule (user-service), since both services expose paths under
 * `/api/users`. Everything else maps by its first path segment.
 *
 * Keeping the routing table as pure data/regex (no framework) makes the edge
 * mapping trivial to unit-test and reason about.
 */
const MATCHERS: { pattern: RegExp; service: DownstreamService }[] = [
  { pattern: /^\/api\/auth(\/|$)/, service: 'auth' },
  { pattern: /^\/api\/users\/[^/]+\/roles(\/|$)/, service: 'role' },
  { pattern: /^\/api\/users(\/|$)/, service: 'user' },
  { pattern: /^\/api\/roles(\/|$)/, service: 'role' },
  { pattern: /^\/api\/audit(\/|$)/, service: 'audit' },
  { pattern: /^\/api\/ai(\/|$)/, service: 'ai' },
];

/**
 * Resolves which downstream service should handle a given request path. Returns
 * null when no route matches (the caller maps that to 404). The `bff` prefix is
 * intentionally excluded — those paths are served locally by the aggregator.
 */
export function resolveRoute(
  path: string,
  services: ServiceUrls,
): ResolvedRoute | null {
  const cleanPath = path.split('?')[0];
  for (const matcher of MATCHERS) {
    if (matcher.pattern.test(cleanPath)) {
      return { service: matcher.service, baseUrl: services[matcher.service] };
    }
  }
  return null;
}
