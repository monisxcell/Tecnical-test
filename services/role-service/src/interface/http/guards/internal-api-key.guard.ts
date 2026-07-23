import { timingSafeEqual } from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { APP_CONFIG, AppConfig } from '../../../infrastructure/config/configuration';

export const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';

/**
 * Protects the service-to-service internal endpoints with a shared secret
 * (`INTERNAL_API_KEY`, header `x-internal-api-key`). These endpoints are not
 * meant for end users and are never exposed through the gateway.
 *
 * Security properties:
 *  - fail-closed: if no key is configured, every request is denied (the feature
 *    is effectively disabled rather than left open);
 *  - constant-time comparison (`timingSafeEqual`) so the response time does not
 *    leak how many leading bytes of a guessed key are correct.
 */
@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const configured = this.config.internal.apiKey;
    // Fail-closed: an unconfigured secret disables the endpoint entirely.
    if (!configured) {
      throw new UnauthorizedException('Internal endpoint disabled');
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers[INTERNAL_API_KEY_HEADER];
    const presented = Array.isArray(header) ? header[0] : header;
    if (typeof presented !== 'string' || !this.matches(presented, configured)) {
      throw new UnauthorizedException('Invalid internal API key');
    }
    return true;
  }

  private matches(presented: string, configured: string): boolean {
    const a = Buffer.from(presented);
    const b = Buffer.from(configured);
    // timingSafeEqual requires equal-length buffers; a length mismatch is an
    // immediate (still constant-time-per-comparison) failure.
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  }
}
