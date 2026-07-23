import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../../infrastructure/config/configuration';
import { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Fine-grained authorization guard (architecture doc 5.2). The read-only audit
 * API is restricted to auditor/admin callers: the caller must hold one of the
 * configured reader roles (`AUDIT_READER_ROLES`, default `admin`). The check
 * runs against the `roles` claim attached by {@link JwtAuthGuard}. Fail-closed:
 * no verified token or an insufficient claim denies access.
 */
@Injectable()
export class AuditReaderGuard implements CanActivate {
  private readonly readerRoles: Set<string>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.readerRoles = new Set(
      config.authorization.readerRoles.map((r) => r.toLowerCase()),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = request.auth;
    if (!auth) {
      // JwtAuthGuard must run first; absence means the request is unauthenticated.
      throw new UnauthorizedException('Authentication required');
    }

    const held = (auth.roles ?? []).map((r) => r.toLowerCase());
    const allowed = held.some((role) => this.readerRoles.has(role));
    if (!allowed) {
      throw new ForbiddenException(
        'An auditor or administrative role is required to read the audit log',
      );
    }
    return true;
  }
}
