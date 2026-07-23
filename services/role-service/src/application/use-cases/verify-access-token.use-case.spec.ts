import { VerifiedToken } from '../ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from './verify-access-token.use-case';

describe('VerifyAccessTokenUseCase', () => {
  it('delegates to the verifier', () => {
    const claims: VerifiedToken = {
      subject: 'u-1',
      email: 'a@b.com',
      roles: ['admin'],
      jti: 'j1',
      expiresAt: new Date(),
    };
    const verifier = { verify: jest.fn().mockReturnValue(claims), algorithm: jest.fn() };
    const useCase = new VerifyAccessTokenUseCase(verifier);
    expect(useCase.execute('tok')).toBe(claims);
    expect(verifier.verify).toHaveBeenCalledWith('tok');
  });
});
