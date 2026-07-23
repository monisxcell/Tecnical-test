import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { VerifiedToken } from '../../../application/ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from '../../../application/use-cases/verify-access-token.use-case';
import { InvalidTokenError } from '../../../domain/errors/gateway-error';
import { normalizePath } from '../routing/normalize-path';
import { isPublicRoute } from './public-routes';

export interface AuthenticatedRequest extends Request {
  auth?: VerifiedToken;
}

/**
 * Coarse edge authentication guard applied to every route. Public routes (auth
 * login/register/refresh, JWKS, health, CORS preflight) pass through untouched;
 * every other route requires a valid Bearer access token before the request is
 * forwarded downstream. Verification is local and distributed (architecture doc
 * 5.1/5.2); fine-grained authorization stays in each service.
 *
 * Fail-closed: any verification failure raises {@link InvalidTokenError} (401).
 */
@Injectable()
export class EdgeAuthGuard implements CanActivate {
  constructor(private readonly verifyToken: VerifyAccessTokenUseCase) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // Same normalized path the proxy routes on, so the public check and routing
    // can never disagree.
    const path = normalizePath(request.originalUrl ?? request.url);
    if (isPublicRoute(request.method, path)) {
      return true;
    }

    const token = this.extractBearer(request);
    if (!token) {
      throw new InvalidTokenError('Missing bearer token');
    }
    try {
      request.auth = this.verifyToken.execute(token);
      return true;
    } catch {
      throw new InvalidTokenError('Invalid or expired token');
    }
  }

  private extractBearer(request: Request): string | null {
    const header = request.headers.authorization;
    if (!header) return null;
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
    return value.trim();
  }
}
