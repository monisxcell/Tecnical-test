import { UnauthorizedException } from '@nestjs/common';
import { AccessTokenGuard } from './access-token.guard';

function context(headers: Record<string, string>) {
  const request: any = { headers };
  return {
    request,
    ctx: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any,
  };
}

describe('AccessTokenGuard', () => {
  it('rejects a request without an Authorization header', async () => {
    const validate = { execute: jest.fn() } as any;
    const guard = new AccessTokenGuard(validate);
    const { ctx } = context({});
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(validate.execute).not.toHaveBeenCalled();
  });

  it('rejects a non-bearer scheme', async () => {
    const validate = { execute: jest.fn() } as any;
    const guard = new AccessTokenGuard(validate);
    const { ctx } = context({ authorization: 'Basic abc' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('attaches claims and raw token on success', async () => {
    const claims = { subject: 'user-1', jti: 'j1' };
    const validate = { execute: jest.fn().mockResolvedValue(claims) } as any;
    const guard = new AccessTokenGuard(validate);
    const { ctx, request } = context({ authorization: 'Bearer tok-123' });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.auth).toBe(claims);
    expect(request.accessToken).toBe('tok-123');
    expect(validate.execute).toHaveBeenCalledWith('tok-123');
  });

  it('rejects when validation fails', async () => {
    const validate = {
      execute: jest.fn().mockRejectedValue(new Error('revoked')),
    } as any;
    const guard = new AccessTokenGuard(validate);
    const { ctx } = context({ authorization: 'Bearer tok-123' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
