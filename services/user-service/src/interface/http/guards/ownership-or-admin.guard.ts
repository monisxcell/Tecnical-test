import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../../infrastructure/config/configuration';
import { isAdmin } from './admin.guard';
import { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Self-service authorization for per-resource routes (`GET`/`PATCH /users/:id`).
 * Access is granted when the caller either holds an administrative role or is
 * the owner of the target profile (`:id` === token `subject`). Otherwise a 403
 * is returned. Fail-closed: no verified token denies access.
 *
 * This closes the Broken Access Control gap (OWASP A01): a plain authenticated
 * user can only read/update their own profile, not another user's.
 */
@Injectable()
export class OwnershipOrAdminGuard implements CanActivate {
  private readonly adminRoles: Set<string>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.adminRoles = new Set(
      config.authorization.adminRoles.map((r) => r.toLowerCase()),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = request.auth;
    if (!auth) {
      throw new UnauthorizedException('Authentication required');
    }

    if (isAdmin(auth.roles, this.adminRoles)) {
      return true;
    }

    const targetId = request.params?.id;
    if (targetId && targetId === auth.subject) {
      return true;
    }

    throw new ForbiddenException(
      'You may only access your own user profile',
    );
  }
}
