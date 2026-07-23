import { AuthUser, JwtClaims } from '../models/auth.model';

/** Roles that grant administrative capabilities in the UI. Matches the
 *  services' default USER_ADMIN_ROLES / ROLE_ADMIN_ROLES (`admin`). */
export const ADMIN_ROLES = ['admin'];

/** Decodes a JWT payload without verifying the signature. Verification is the
 *  gateway/services' job; the SPA only reads claims to shape the UI. */
export function decodeJwt(token: string): JwtClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '=');
    const json = decodeBase64(padded);
    return JSON.parse(json) as JwtClaims;
  } catch {
    return null;
  }
}

function decodeBase64(value: string): string {
  if (typeof atob === 'function') {
    return decodeURIComponent(
      atob(value)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
  }
  // Node / SSR fallback (e.g. unit tests without a DOM atob).
  const g = globalThis as { Buffer?: { from(v: string, enc: string): { toString(enc: string): string } } };
  if (g.Buffer) {
    return g.Buffer.from(value, 'base64').toString('utf8');
  }
  throw new Error('No base64 decoder available');
}

export function isAdminRoles(roles: string[]): boolean {
  const lowered = roles.map((r) => r.toLowerCase());
  return ADMIN_ROLES.some((r) => lowered.includes(r));
}

/** Builds the authenticated principal from an access token, or null if the
 *  token is malformed or already expired. */
export function authUserFromToken(token: string): AuthUser | null {
  const claims = decodeJwt(token);
  if (!claims || !claims.sub) {
    return null;
  }
  const expiresAt = claims.exp ? claims.exp * 1000 : null;
  if (expiresAt !== null && expiresAt <= Date.now()) {
    return null;
  }
  const roles = claims.roles ?? [];
  return {
    id: claims.sub,
    roles,
    isAdmin: isAdminRoles(roles),
    expiresAt,
  };
}
