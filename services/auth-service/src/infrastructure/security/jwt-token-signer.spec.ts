import { InvalidTokenError } from '../../domain/errors/domain-error';
import { JwtTokenSigner } from './jwt-token-signer';

describe('JwtTokenSigner (HS256)', () => {
  const signer = new JwtTokenSigner({
    algorithm: 'HS256',
    secret: 'a-very-long-test-secret-value-1234567890',
    issuer: 'auth-service',
    audience: 'usersystem',
  });

  it('signs and verifies an access token round-trip', () => {
    const signed = signer.sign({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: ['reader'],
      type: 'access',
      ttlSeconds: 3600,
    });

    expect(signed.token.split('.')).toHaveLength(3);
    expect(signed.jti).toBeDefined();

    const claims = signer.verify(signed.token, 'access');
    expect(claims.subject).toBe('user-1');
    expect(claims.email).toBe('user@acme.com');
    expect(claims.roles).toEqual(['reader']);
    expect(claims.jti).toBe(signed.jti);
    expect(claims.type).toBe('access');
  });

  it('reports its algorithm', () => {
    expect(signer.algorithm()).toBe('HS256');
  });

  it('rejects a token of the wrong type', () => {
    const refresh = signer.sign({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'refresh',
      ttlSeconds: 3600,
    });
    expect(() => signer.verify(refresh.token, 'access')).toThrow(
      InvalidTokenError,
    );
  });

  it('rejects a token signed with a different secret', () => {
    const other = new JwtTokenSigner({
      algorithm: 'HS256',
      secret: 'a-completely-different-secret-value-000',
      issuer: 'auth-service',
      audience: 'usersystem',
    });
    const signed = other.sign({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'access',
      ttlSeconds: 3600,
    });
    expect(() => signer.verify(signed.token)).toThrow(InvalidTokenError);
  });

  it('rejects an expired token', () => {
    const signed = signer.sign({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'access',
      ttlSeconds: -10, // already expired
    });
    expect(() => signer.verify(signed.token)).toThrow(InvalidTokenError);
  });

  it('throws if HS256 is configured without a secret', () => {
    expect(
      () =>
        new JwtTokenSigner({
          algorithm: 'HS256',
          secret: '',
          issuer: 'auth-service',
          audience: 'usersystem',
        }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rejects a weak HS256 secret (fail-closed at construction)', () => {
    expect(
      () =>
        new JwtTokenSigner({
          algorithm: 'HS256',
          secret: 'too-short',
          issuer: 'auth-service',
          audience: 'usersystem',
        }),
    ).toThrow(/at least 32 bytes/);
  });

  it('requires key pair when RS256 is selected', () => {
    expect(
      () =>
        new JwtTokenSigner({
          algorithm: 'RS256',
          secret: '',
          issuer: 'auth-service',
          audience: 'usersystem',
        }),
    ).toThrow(/RS256/);
  });
});
