import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppConfig } from '../../../infrastructure/config/configuration';
import { IngestRolesGuard } from './ingest-roles.guard';

function context(auth?: { roles?: string[] }): ExecutionContext {
  const request = { auth };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

const config = {
  authorization: { ingestRoles: ['admin', 'curator'] },
} as AppConfig;

describe('IngestRolesGuard', () => {
  it('allows a caller holding a curator role (case-insensitive)', () => {
    const guard = new IngestRolesGuard(config);
    expect(guard.canActivate(context({ roles: ['CURATOR'] }))).toBe(true);
  });

  it('allows the admin role', () => {
    const guard = new IngestRolesGuard(config);
    expect(guard.canActivate(context({ roles: ['admin'] }))).toBe(true);
  });

  it('rejects an authenticated user without a curator role (403)', () => {
    const guard = new IngestRolesGuard(config);
    expect(() => guard.canActivate(context({ roles: ['user'] }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a caller with no roles claim', () => {
    const guard = new IngestRolesGuard(config);
    expect(() => guard.canActivate(context({}))).toThrow(ForbiddenException);
  });

  it('fails closed when no verified token is attached', () => {
    const guard = new IngestRolesGuard(config);
    expect(() => guard.canActivate(context(undefined))).toThrow(
      UnauthorizedException,
    );
  });
});
