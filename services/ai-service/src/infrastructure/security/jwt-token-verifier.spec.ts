import * as jwt from 'jsonwebtoken';
import { InvalidTokenError } from '../../domain/errors/domain-error';
import { JwtTokenVerifier } from './jwt-token-verifier';

const secret = 'a'.repeat(40);
const base = {
  algorithm: 'HS256',
  secret,
  issuer: 'auth-service',
  audience: 'usersystem',
};

function sign(claims: Record<string, unknown>): string {
  return jwt.sign(claims, secret, {
    algorithm: 'HS256',
    issuer: 'auth-service',
    audience: 'usersystem',
    expiresIn: '1h',
  });
}

describe('JwtTokenVerifier', () => {
  it('verifies a valid access token and extracts claims', () => {
    const verifier = new JwtTokenVerifier(base);
    const token = sign({ sub: 'u1', jti: 'j1', email: 'u@x.io', roles: ['admin'] });
    const result = verifier.verify(token);
    expect(result.subject).toBe('u1');
    expect(result.roles).toEqual(['admin']);
    expect(verifier.algorithm()).toBe('HS256');
  });

  it('rejects a refresh token', () => {
    const verifier = new JwtTokenVerifier(base);
    const token = sign({ sub: 'u1', jti: 'j1', type: 'refresh' });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token missing required claims', () => {
    const verifier = new JwtTokenVerifier(base);
    const token = sign({ sub: 'u1' }); // no jti
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token signed with a different secret', () => {
    const verifier = new JwtTokenVerifier(base);
    const token = jwt.sign({ sub: 'u1', jti: 'j1' }, 'b'.repeat(40), {
      algorithm: 'HS256',
      issuer: 'auth-service',
      audience: 'usersystem',
    });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('requires a sufficiently long HS256 secret', () => {
    expect(() => new JwtTokenVerifier({ ...base, secret: 'short' })).toThrow(
      /at least/,
    );
  });

  it('requires a public key for RS256', () => {
    expect(() =>
      new JwtTokenVerifier({ ...base, algorithm: 'RS256', secret: '' }),
    ).toThrow(/RS256/);
  });
});
