import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Rate-limit guard whose tracker is derived from the IP the gateway actually
 * verified, not from a client-controlled forwarding header.
 *
 * Deployment assumption: the gateway sits behind exactly the proxy configured by
 * `trust proxy` (set to a single hop in `main.ts`). Under that assumption `req.ip`
 * is the address reported by the one trusted proxy; additional `X-Forwarded-For`
 * entries a client may send are ignored, so rotating `X-Forwarded-For` cannot
 * mint a fresh counter and bypass the limit. When no proxy is present it falls
 * back to the raw TCP peer address. This keeps the edge limit non-evadable and
 * shared across replicas via the Redis storage (architecture doc 5.3).
 */
@Injectable()
export class EdgeThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(
    req: Record<string, unknown> & {
      ip?: string;
      socket?: { remoteAddress?: string };
    },
  ): Promise<string> {
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  }
}
