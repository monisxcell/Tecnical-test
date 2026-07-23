import { authUserFromToken, decodeJwt, isAdminRoles } from './jwt';

/** Builds an unsigned JWT string with the given payload for decode tests. */
function makeToken(payload: Record<string, unknown>): string {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  return `${header}.${body}.signature`;
}

function base64url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('jwt utils', () => {
  const future = Math.floor(Date.now() / 1000) + 3600;
  const past = Math.floor(Date.now() / 1000) - 10;

  it('decodes a well-formed token payload', () => {
    const token = makeToken({ sub: 'u1', roles: ['admin'], type: 'access', exp: future });
    const claims = decodeJwt(token);
    expect(claims?.sub).toBe('u1');
    expect(claims?.roles).toEqual(['admin']);
  });

  it('returns null for a malformed token', () => {
    expect(decodeJwt('not-a-jwt')).toBeNull();
  });

  it('detects admin roles case-insensitively', () => {
    expect(isAdminRoles(['ADMIN'])).toBe(true);
    expect(isAdminRoles(['editor'])).toBe(false);
  });

  it('builds an admin principal from a valid token', () => {
    const token = makeToken({ sub: 'u1', roles: ['admin'], type: 'access', exp: future });
    const user = authUserFromToken(token);
    expect(user).toEqual({
      id: 'u1',
      roles: ['admin'],
      isAdmin: true,
      expiresAt: future * 1000,
    });
  });

  it('builds a non-admin principal', () => {
    const token = makeToken({ sub: 'u2', roles: ['viewer'], type: 'access', exp: future });
    const user = authUserFromToken(token);
    expect(user?.isAdmin).toBe(false);
  });

  it('rejects an expired token', () => {
    const token = makeToken({ sub: 'u1', roles: [], type: 'access', exp: past });
    expect(authUserFromToken(token)).toBeNull();
  });

  it('rejects a token without subject', () => {
    const token = makeToken({ roles: ['admin'], type: 'access', exp: future });
    expect(authUserFromToken(token)).toBeNull();
  });
});
