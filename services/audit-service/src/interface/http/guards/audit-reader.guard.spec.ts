import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppConfig } from '../../../infrastructure/config/configuration';
import { AuditReaderGuard } from './audit-reader.guard';

function context(auth?: { roles?: string[] }) {
  const request: any = { auth };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

const config = {
  authorization: { readerRoles: ['auditor', 'admin'] },
} as AppConfig;

describe('AuditReaderGuard', () => {
  it('allows a caller holding a reader role (case-insensitive)', () => {
    const guard = new AuditReaderGuard(config);
    expect(guard.canActivate(context({ roles: ['AUDITOR'] }))).toBe(true);
  });

  it('allows an admin caller', () => {
    const guard = new AuditReaderGuard(config);
    expect(guard.canActivate(context({ roles: ['admin'] }))).toBe(true);
  });

  it('rejects a caller without a reader role', () => {
    const guard = new AuditReaderGuard(config);
    expect(() => guard.canActivate(context({ roles: ['user'] }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a caller with no roles claim', () => {
    const guard = new AuditReaderGuard(config);
    expect(() => guard.canActivate(context({}))).toThrow(ForbiddenException);
  });

  it('fails closed when no verified token is attached', () => {
    const guard = new AuditReaderGuard(config);
    expect(() => guard.canActivate(context(undefined))).toThrow(
      UnauthorizedException,
    );
  });
});
