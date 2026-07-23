import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  APP_CONFIG,
  AppConfig,
} from '../../../infrastructure/config/configuration';
import { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Fine-grained authorization guard for knowledge-base ingestion
 * (architecture doc 5.2). Only callers holding one of the configured curator
 * roles (`AI_INGEST_ROLES`, default `admin`) may write documents into the vector
 * store. This is the primary defense against KB poisoning / stored prompt
 * injection: an authenticated but unprivileged user cannot ingest.
 *
 * Fail-closed: a missing verified token or an insufficient `roles` claim denies
 * access. The check runs against the `roles` claim attached by
 * {@link JwtAuthGuard}, compared case-insensitively.
 */
@Injectable()
export class IngestRolesGuard implements CanActivate {
  private readonly allowedRoles: Set<string>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.allowedRoles = new Set(
      config.authorization.ingestRoles.map((r) => r.toLowerCase()),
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
    const allowed = held.some((role) => this.allowedRoles.has(role));
    if (!allowed) {
      throw new ForbiddenException(
        'A curator role is required to ingest documents',
      );
    }
    return true;
  }
}
