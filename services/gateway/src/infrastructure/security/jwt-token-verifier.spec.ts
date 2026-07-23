import * as jwt from 'jsonwebtoken';
import { InvalidTokenError } from '../../domain/errors/gateway-error';
import { JwtTokenVerifier } from './jwt-token-verifier';

const SECRET = 'x'.repeat(32);
const baseConfig = {
  algorithm: 'HS256',
  secret: SECRET,
  issuer: 'auth-service',
  audience: 'usersystem',
};

function sign(payload: object, options: jwt.SignOptions = {}): string {
  return jwt.sign(payload, SECRET, {
    issuer: 'auth-service',
    audience: 'usersystem',
    expiresIn: '1h',
    ...options,
  });
}

describe('JwtTokenVerifier', () => {
  it('rejects a short HS256 secret', () => {
    expect(() => new JwtTokenVerifier({ ...baseConfig, secret: 'short' })).toThrow();
  });

  it('requires a secret for HS256', () => {
    expect(() => new JwtTokenVerifier({ ...baseConfig, secret: '' })).toThrow();
  });

  it('requires a public key for RS256', () => {
    expect(
      () =>
        new JwtTokenVerifier({
          ...baseConfig,
          algorithm: 'RS256',
          secret: '',
          publicKey: undefined,
        }),
    ).toThrow();
  });

  it('verifies a valid access token', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = sign({
      sub: 'u-1',
      jti: 'j1',
      email: 'a@b.c',
      roles: ['user'],
      type: 'access',
    });

    const result = verifier.verify(token);
    expect(result.subject).toBe('u-1');
    expect(result.roles).toEqual(['user']);
    expect(verifier.algorithm()).toBe('HS256');
  });

  it('rejects a token signed with a different secret', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = jwt.sign({ sub: 'u', jti: 'j' }, 'y'.repeat(32), {
      issuer: 'auth-service',
      audience: 'usersystem',
    });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects the alg:none attack', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = jwt.sign({ sub: 'u', jti: 'j' }, '', {
      algorithm: 'none',
      issuer: 'auth-service',
      audience: 'usersystem',
    });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token with the wrong audience', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = sign({ sub: 'u', jti: 'j' }, { audience: 'other' });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a refresh token', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = sign({ sub: 'u', jti: 'j', type: 'refresh' });
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });

  it('rejects a token missing required claims', () => {
    const verifier = new JwtTokenVerifier(baseConfig);
    const token = sign({ sub: 'u' }); // no jti
    expect(() => verifier.verify(token)).toThrow(InvalidTokenError);
  });
});
