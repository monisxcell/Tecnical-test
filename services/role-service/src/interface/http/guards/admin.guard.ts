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
 * Fine-grained authorization guard (architecture doc 5.2). Role-management
 * operations require the caller to hold one of the configured administrative
 * roles (`ROLE_ADMIN_ROLES`, default `admin`). The check runs against the
 * `roles` claim attached by {@link JwtAuthGuard}. Fail-closed: no verified token
 * or an insufficient claim denies access. role-service is the source of truth
 * for assignments; those propagate into the `roles` claim of the next token
 * auth-service issues.
 */
@Injectable()
export class AdminGuard implements CanActivate {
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
      // JwtAuthGuard must run first; absence means the request is unauthenticated.
      throw new UnauthorizedException('Authentication required');
    }

    const held = (auth.roles ?? []).map((r) => r.toLowerCase());
    const allowed = held.some((role) => this.adminRoles.has(role));
    if (!allowed) {
      throw new ForbiddenException(
        'An administrative role is required for this operation',
      );
    }
    return true;
  }
}
