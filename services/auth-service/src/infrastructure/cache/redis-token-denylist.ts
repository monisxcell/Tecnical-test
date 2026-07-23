import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { TokenDenylist } from '../../application/ports/token-denylist.port';
import { REDIS_CLIENT } from './redis.provider';

/**
 * Redis-backed JWT denylist. Each revoked jti is stored with an EXPIRE equal to
 * the token's remaining lifetime, so revocations self-clean and never outlive
 * the token they invalidate (architecture doc 5.1).
 */
@Injectable()
export class RedisTokenDenylist implements TokenDenylist {
  private static readonly PREFIX = 'auth:denylist:';

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async revoke(jti: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.key(jti), '1', 'EX', Math.max(1, ttlSeconds));
  }

  async isRevoked(jti: string): Promise<boolean> {
    const value = await this.redis.exists(this.key(jti));
    return value === 1;
  }

  private key(jti: string): string {
    return `${RedisTokenDenylist.PREFIX}${jti}`;
  }
}
