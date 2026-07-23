import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppConfig } from '../../../infrastructure/config/configuration';
import { AdminGuard, isAdmin } from './admin.guard';

function context(auth?: { roles?: string[] }) {
  const request: any = { auth };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

const config = {
  authorization: { adminRoles: ['admin', 'superuser'] },
} as AppConfig;

describe('AdminGuard', () => {
  it('allows a caller holding an admin role (case-insensitive)', () => {
    const guard = new AdminGuard(config);
    expect(guard.canActivate(context({ roles: ['ADMIN'] }))).toBe(true);
  });

  it('allows an alternative configured admin role', () => {
    const guard = new AdminGuard(config);
    expect(guard.canActivate(context({ roles: ['superuser'] }))).toBe(true);
  });

  it('rejects a caller without any admin role', () => {
    const guard = new AdminGuard(config);
    expect(() => guard.canActivate(context({ roles: ['user'] }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a caller with no roles claim', () => {
    const guard = new AdminGuard(config);
    expect(() => guard.canActivate(context({}))).toThrow(ForbiddenException);
  });

  it('fails closed when no verified token is attached', () => {
    const guard = new AdminGuard(config);
    expect(() => guard.canActivate(context(undefined))).toThrow(
      UnauthorizedException,
    );
  });
});

describe('isAdmin', () => {
  const admins = new Set(['admin']);
  it('is true when a role matches (case-insensitive)', () => {
    expect(isAdmin(['Admin'], admins)).toBe(true);
  });
  it('is false for a non-admin or missing roles', () => {
    expect(isAdmin(['user'], admins)).toBe(false);
    expect(isAdmin(undefined, admins)).toBe(false);
  });
});
