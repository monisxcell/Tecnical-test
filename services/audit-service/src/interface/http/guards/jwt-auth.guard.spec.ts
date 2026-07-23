import { UnauthorizedException } from '@nestjs/common';
import { VerifiedToken } from '../../../application/ports/token-verifier.port';
import { JwtAuthGuard } from './jwt-auth.guard';

function context(headers: Record<string, string> = {}) {
  const request: any = { headers };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    _request: request,
  } as any;
}

const verified: VerifiedToken = {
  subject: 'u-1',
  email: 'a@b.com',
  roles: ['admin'],
  jti: 'jti-1',
  expiresAt: new Date(),
};

describe('JwtAuthGuard', () => {
  it('accepts a valid bearer token and attaches claims', () => {
    const verify = { execute: jest.fn().mockReturnValue(verified) };
    const guard = new JwtAuthGuard(verify as never);
    const ctx = context({ authorization: 'Bearer good' });
    expect(guard.canActivate(ctx)).toBe(true);
    expect(ctx._request.auth).toBe(verified);
    expect(verify.execute).toHaveBeenCalledWith('good');
  });

  it('rejects a missing Authorization header', () => {
    const guard = new JwtAuthGuard({ execute: jest.fn() } as never);
    expect(() => guard.canActivate(context())).toThrow(UnauthorizedException);
  });

  it('rejects a non-bearer scheme', () => {
    const guard = new JwtAuthGuard({ execute: jest.fn() } as never);
    expect(() =>
      guard.canActivate(context({ authorization: 'Basic abc' })),
    ).toThrow(UnauthorizedException);
  });

  it('rejects when verification throws', () => {
    const verify = {
      execute: jest.fn(() => {
        throw new Error('bad token');
      }),
    };
    const guard = new JwtAuthGuard(verify as never);
    expect(() =>
      guard.canActivate(context({ authorization: 'Bearer bad' })),
    ).toThrow(UnauthorizedException);
  });
});
