import { VerifiedToken } from '../ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from './verify-access-token.use-case';

describe('VerifyAccessTokenUseCase', () => {
  it('delegates to the token verifier', () => {
    const verified: VerifiedToken = {
      subject: 'user-1',
      email: 'a@b.com',
      roles: ['admin'],
      jti: 'jti-1',
      expiresAt: new Date(),
    };
    const verifier = {
      verify: jest.fn().mockReturnValue(verified),
      algorithm: () => 'HS256',
    };
    const useCase = new VerifyAccessTokenUseCase(verifier);
    expect(useCase.execute('token')).toBe(verified);
    expect(verifier.verify).toHaveBeenCalledWith('token');
  });
});
