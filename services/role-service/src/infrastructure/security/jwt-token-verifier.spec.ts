import * as jwt from 'jsonwebtoken';
import { InvalidTokenError } from '../../domain/errors/domain-error';
import { JwtTokenVerifier } from './jwt-token-verifier';

const SECRET = 'a'.repeat(40); // >= 32 bytes
const ISSUER = 'auth-service';
const AUDIENCE = 'usersystem';

function verifier(
  overrides: Partial<ConstructorParameters<typeof JwtTokenVerifier>[0]> = {},
) {
  return new JwtTokenVerifier({
    algorithm: 'HS256',
    secret: SECRET,
    issuer: ISSUER,
    audience: AUDIENCE,
    ...overrides,
  });
}

function sign(
  payload: Record<string, unknown>,
  opts: jwt.SignOptions = {},
): string {
  return jwt.sign(payload, SECRET, {
    algorithm: 'HS256',
    issuer: ISSUER,
    audience: AUDIENCE,
    subject: 'u-1',
    expiresIn: 3600,
    jwtid: 'jti-1',
    ...opts,
  });
}

describe('JwtTokenVerifier', () => {
  it('rejects a missing HS256 secret at construction', () => {
    expect(() => verifier({ secret: '' })).toThrow(/JWT_SECRET is required/);
  });

  it('rejects a too-short HS256 secret at construction', () => {
    expect(() => verifier({ secret: 'short' })).toThrow(/at least 32 bytes/);
  });

  it('requires a public key for RS256', () => {
    expect(() =>
      verifier({ algorithm: 'RS256', secret: SECRET, publicKey: undefined }),
    ).toThrow(/JWT_PUBLIC_KEY/);
  });

  it('verifies a valid access token and returns claims (including roles)', () => {
    const token = sign({ email: 'a@b.com', roles: ['admin'], type: 'access' });
    const claims = verifier().verify(token);
    expect(claims.subject).toBe('u-1');
    expect(claims.email).toBe('a@b.com');
    expect(claims.roles).toEqual(['admin']);
    expect(claims.jti).toBe('jti-1');
  });

  it('reports the configured algorithm', () => {
    expect(verifier().algorithm()).toBe('HS256');
  });

  it('rejects a token signed with a different secret', () => {
    const token = jwt.sign({ type: 'access' }, 'b'.repeat(40), {
      algorithm: 'HS256',
      issuer: ISSUER,
      audience: AUDIENCE,
      subject: 'u-1',
      expiresIn: 3600,
      jwtid: 'jti-1',
    });
    expect(() => verifier().verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a wrong issuer', () => {
    const token = sign({ type: 'access' }, { issuer: 'evil' });
    expect(() => verifier().verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects an expired token', () => {
    const token = sign({ type: 'access' }, { expiresIn: -10 });
    expect(() => verifier().verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects the alg none / unsigned token', () => {
    const token = jwt.sign({ type: 'access', sub: 'u-1', jti: 'x' }, '', {
      algorithm: 'none',
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    expect(() => verifier().verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a refresh token (only access tokens authorize)', () => {
    const token = sign({ type: 'refresh' });
    expect(() => verifier().verify(token)).toThrow(/access token is required/);
  });

  it('rejects a token missing required claims', () => {
    const token = jwt.sign({ type: 'access' }, SECRET, {
      algorithm: 'HS256',
      issuer: ISSUER,
      audience: AUDIENCE,
      subject: 'u-1',
      expiresIn: 3600,
    });
    expect(() => verifier().verify(token)).toThrow(/missing required claims/);
  });

  it('defaults roles to an empty array when the claim is absent', () => {
    const token = sign({ type: 'access' });
    expect(verifier().verify(token).roles).toEqual([]);
  });
});
