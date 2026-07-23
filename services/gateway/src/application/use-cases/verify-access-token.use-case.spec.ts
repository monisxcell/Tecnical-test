import { VerifiedToken } from '../ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from './verify-access-token.use-case';

describe('VerifyAccessTokenUseCase', () => {
  it('delegates to the verifier port', () => {
    const claims: VerifiedToken = {
      subject: 'u-1',
      email: 'a@b.c',
      roles: ['user'],
      jti: 'j1',
      expiresAt: new Date(),
    };
    const verifier = {
      verify: jest.fn().mockReturnValue(claims),
      algorithm: () => 'HS256',
    };
    const useCase = new VerifyAccessTokenUseCase(verifier);

    expect(useCase.execute('tok')).toBe(claims);
    expect(verifier.verify).toHaveBeenCalledWith('tok');
  });

  it('propagates verification errors', () => {
    const verifier = {
      verify: jest.fn(() => {
        throw new Error('bad');
      }),
      algorithm: () => 'HS256',
    };
    const useCase = new VerifyAccessTokenUseCase(verifier);
    expect(() => useCase.execute('tok')).toThrow('bad');
  });
});
