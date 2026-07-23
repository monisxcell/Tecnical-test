import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { ValidateTokenUseCase } from '../../../application/use-cases/validate-token.use-case';
import { VerifiedToken } from '../../../application/ports/token-signer.port';

export interface AuthenticatedRequest extends Request {
  auth?: VerifiedToken;
  accessToken?: string;
}

/**
 * Guard that enforces a valid, non-revoked access token (Bearer). On success it
 * attaches the verified claims and the raw token to the request so downstream
 * handlers (e.g. logout) can act on them.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly validateToken: ValidateTokenUseCase) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearer(request);
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }
    try {
      request.auth = await this.validateToken.execute(token);
      request.accessToken = token;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or revoked token');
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
