import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { VerifiedToken } from '../../../application/ports/token-verifier.port';
import { VerifyAccessTokenUseCase } from '../../../application/use-cases/verify-access-token.use-case';

export interface AuthenticatedRequest extends Request {
  auth?: VerifiedToken;
}

/**
 * Guard that enforces a valid access token (Bearer) issued by auth-service.
 * Verification is local and distributed (architecture doc 5.1); on success it
 * attaches the verified claims to the request for downstream handlers/auditing
 * and the {@link RolesGuard}.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly verifyToken: VerifyAccessTokenUseCase) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearer(request);
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }
    try {
      request.auth = this.verifyToken.execute(token);
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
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
