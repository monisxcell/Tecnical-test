import { InvalidTokenError } from '../../domain/errors/domain-error';
import {
  TokenVerifier,
  VerifiedToken,
} from '../ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from './verify-access-token.use-case';

class StubVerifier implements TokenVerifier {
  public shouldThrow = false;
  algorithm(): string {
    return 'HS256';
  }
  verify(token: string): VerifiedToken {
    if (this.shouldThrow) {
      throw new InvalidTokenError('bad');
    }
    return {
      subject: 'u-1',
      email: 'a@b.com',
      roles: ['user'],
      jti: `jti-${token}`,
      expiresAt: new Date('2100-01-01T00:00:00Z'),
    };
  }
}

describe('VerifyAccessTokenUseCase', () => {
  it('returns the verified claims', () => {
    const useCase = new VerifyAccessTokenUseCase(new StubVerifier());
    const claims = useCase.execute('tok');
    expect(claims.subject).toBe('u-1');
    expect(claims.jti).toBe('jti-tok');
  });

  it('propagates verification errors', () => {
    const verifier = new StubVerifier();
    verifier.shouldThrow = true;
    const useCase = new VerifyAccessTokenUseCase(verifier);
    expect(() => useCase.execute('tok')).toThrow(InvalidTokenError);
  });
});
