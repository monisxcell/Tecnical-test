import { TokenVerifier, VerifiedToken } from '../ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from './verify-access-token.use-case';

describe('VerifyAccessTokenUseCase', () => {
  it('delegates verification to the verifier port', () => {
    const verified: VerifiedToken = {
      subject: 'u1',
      email: 'u@x.io',
      roles: ['admin'],
      jti: 'j1',
      expiresAt: new Date(),
    };
    const verifier: TokenVerifier = {
      verify: jest.fn().mockReturnValue(verified),
      algorithm: () => 'HS256',
    };
    const uc = new VerifyAccessTokenUseCase(verifier);
    expect(uc.execute('token')).toBe(verified);
    expect(verifier.verify).toHaveBeenCalledWith('token');
  });
});
