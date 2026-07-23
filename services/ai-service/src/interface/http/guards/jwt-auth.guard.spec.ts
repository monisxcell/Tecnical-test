import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { VerifyAccessTokenUseCase } from '../../../application/use-cases/verify-access-token.use-case';
import { JwtAuthGuard } from './jwt-auth.guard';

function contextWith(headers: Record<string, string>): ExecutionContext {
  const req: { headers: Record<string, string>; auth?: unknown } = { headers };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  it('attaches verified claims for a valid bearer token', () => {
    const verified = { subject: 'u1' };
    const verify = {
      execute: jest.fn().mockReturnValue(verified),
    } as unknown as VerifyAccessTokenUseCase;
    const guard = new JwtAuthGuard(verify);
    const ctx = contextWith({ authorization: 'Bearer good-token' });

    expect(guard.canActivate(ctx)).toBe(true);
    expect(verify.execute).toHaveBeenCalledWith('good-token');
  });

  it('rejects a missing token', () => {
    const verify = { execute: jest.fn() } as unknown as VerifyAccessTokenUseCase;
    const guard = new JwtAuthGuard(verify);
    expect(() => guard.canActivate(contextWith({}))).toThrow(UnauthorizedException);
  });

  it('rejects a non-bearer scheme', () => {
    const verify = { execute: jest.fn() } as unknown as VerifyAccessTokenUseCase;
    const guard = new JwtAuthGuard(verify);
    expect(() =>
      guard.canActivate(contextWith({ authorization: 'Basic abc' })),
    ).toThrow(UnauthorizedException);
  });

  it('rejects an invalid token', () => {
    const verify = {
      execute: jest.fn().mockImplementation(() => {
        throw new Error('bad');
      }),
    } as unknown as VerifyAccessTokenUseCase;
    const guard = new JwtAuthGuard(verify);
    expect(() =>
      guard.canActivate(contextWith({ authorization: 'Bearer bad' })),
    ).toThrow(UnauthorizedException);
  });
});
