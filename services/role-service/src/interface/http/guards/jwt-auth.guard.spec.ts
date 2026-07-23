import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

function context(headers: Record<string, string>) {
  const request: any = { headers };
  return {
    request,
    ctx: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any,
  };
}

describe('JwtAuthGuard', () => {
  it('rejects a request without an Authorization header', () => {
    const verify = { execute: jest.fn() } as any;
    const guard = new JwtAuthGuard(verify);
    const { ctx } = context({});
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
    expect(verify.execute).not.toHaveBeenCalled();
  });

  it('rejects a non-bearer scheme', () => {
    const verify = { execute: jest.fn() } as any;
    const guard = new JwtAuthGuard(verify);
    const { ctx } = context({ authorization: 'Basic abc' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('attaches claims on success', () => {
    const claims = { subject: 'u-1', jti: 'j1', roles: ['admin'] };
    const verify = { execute: jest.fn().mockReturnValue(claims) } as any;
    const guard = new JwtAuthGuard(verify);
    const { ctx, request } = context({ authorization: 'Bearer tok-123' });

    expect(guard.canActivate(ctx)).toBe(true);
    expect(request.auth).toBe(claims);
    expect(verify.execute).toHaveBeenCalledWith('tok-123');
  });

  it('rejects when verification fails', () => {
    const verify = {
      execute: jest.fn(() => {
        throw new Error('bad');
      }),
    } as any;
    const guard = new JwtAuthGuard(verify);
    const { ctx } = context({ authorization: 'Bearer tok-123' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });
});
