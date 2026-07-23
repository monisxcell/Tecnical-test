import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppConfig } from '../../../infrastructure/config/configuration';
import { OwnershipOrAdminGuard } from './ownership-or-admin.guard';

function context(
  auth: { subject?: string; roles?: string[] } | undefined,
  params: Record<string, string> = {},
) {
  const request: any = { auth, params };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

const config = {
  authorization: { adminRoles: ['admin'] },
} as AppConfig;

describe('OwnershipOrAdminGuard', () => {
  const guard = new OwnershipOrAdminGuard(config);

  it('allows an admin to access any profile', () => {
    expect(
      guard.canActivate(
        context({ subject: 'other', roles: ['admin'] }, { id: 'target' }),
      ),
    ).toBe(true);
  });

  it('allows the owner to access their own profile', () => {
    expect(
      guard.canActivate(
        context({ subject: 'me', roles: ['user'] }, { id: 'me' }),
      ),
    ).toBe(true);
  });

  it('rejects a non-admin accessing another profile', () => {
    expect(() =>
      guard.canActivate(
        context({ subject: 'me', roles: ['user'] }, { id: 'someone-else' }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects when there is no target id', () => {
    expect(() =>
      guard.canActivate(context({ subject: 'me', roles: ['user'] }, {})),
    ).toThrow(ForbiddenException);
  });

  it('fails closed when no verified token is attached', () => {
    expect(() => guard.canActivate(context(undefined, { id: 'x' }))).toThrow(
      UnauthorizedException,
    );
  });
});
