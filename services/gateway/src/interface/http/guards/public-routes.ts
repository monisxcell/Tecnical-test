/**
 * Routes reachable without a bearer token. Only the auth entry points needed to
 * obtain a token are public; everything else is gatekept at the edge and then
 * re-authorized by the downstream service (architecture doc 5.2).
 */
const PUBLIC_ROUTES: { method: string; pattern: RegExp }[] = [
  { method: 'POST', pattern: /^\/api\/auth\/login\/?$/ },
  { method: 'POST', pattern: /^\/api\/auth\/register\/?$/ },
  { method: 'POST', pattern: /^\/api\/auth\/refresh\/?$/ },
  // Public key material for distributed JWT validation (JWKS).
  { method: 'GET', pattern: /^\/api\/auth\/\.well-known\/jwks\.json\/?$/ },
];

/** Health probe is always open (used by the compose healthcheck). */
const HEALTH = /^\/health\/?$/;

/**
 * Pure predicate: is this method+path allowed through without authentication?
 * CORS preflight (OPTIONS) is always allowed so the browser can negotiate.
 */
export function isPublicRoute(method: string, path: string): boolean {
  const cleanPath = path.split('?')[0];
  const upper = method.toUpperCase();

  if (upper === 'OPTIONS') {
    return true;
  }
  if (HEALTH.test(cleanPath)) {
    return true;
  }
  return PUBLIC_ROUTES.some(
    (route) => route.method === upper && route.pattern.test(cleanPath),
  );
}
