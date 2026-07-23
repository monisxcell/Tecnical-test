import { InvalidTokenError } from '../../../domain/errors/gateway-error';
import { EdgeAuthGuard } from './edge-auth.guard';

function context(
  method: string,
  url: string,
  headers: Record<string, string> = {},
) {
  const request: Record<string, unknown> = { method, originalUrl: url, url, headers };
  return {
    request,
    ctx: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as never,
  };
}

describe('EdgeAuthGuard', () => {
  it('lets public routes through without a token', () => {
    const verify = { execute: jest.fn() } as never;
    const guard = new EdgeAuthGuard(verify);
    const { ctx } = context('POST', '/api/auth/login');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('normalizes the path before the public check (defense in depth)', () => {
    const verify = { execute: jest.fn() } as never;
    const guard = new EdgeAuthGuard(verify);
    // Duplicate slashes + query must still resolve to the public login route.
    const { ctx } = context('POST', '/api//auth/login?x=1');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects a protected route with no bearer token', () => {
    const verify = { execute: jest.fn() } as never;
    const guard = new EdgeAuthGuard(verify);
    const { ctx } = context('GET', '/api/users');
    expect(() => guard.canActivate(ctx)).toThrow(InvalidTokenError);
  });

  it('rejects a non-bearer scheme', () => {
    const verify = { execute: jest.fn() } as never;
    const guard = new EdgeAuthGuard(verify);
    const { ctx } = context('GET', '/api/users', { authorization: 'Basic x' });
    expect(() => guard.canActivate(ctx)).toThrow(InvalidTokenError);
  });

  it('attaches verified claims and allows a valid token', () => {
    const claims = { subject: 'u-1' };
    const verify = { execute: jest.fn().mockReturnValue(claims) } as never;
    const guard = new EdgeAuthGuard(verify);
    const { ctx, request } = context('GET', '/api/users', {
      authorization: 'Bearer tok',
    });

    expect(guard.canActivate(ctx)).toBe(true);
    expect(request.auth).toBe(claims);
  });

  it('rejects when verification fails (fail-closed)', () => {
    const verify = {
      execute: jest.fn(() => {
        throw new Error('bad');
      }),
    } as never;
    const guard = new EdgeAuthGuard(verify);
    const { ctx } = context('GET', '/api/users', {
      authorization: 'Bearer tok',
    });
    expect(() => guard.canActivate(ctx)).toThrow(InvalidTokenError);
  });
});
