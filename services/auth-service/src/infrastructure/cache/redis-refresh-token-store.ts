import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { RefreshTokenStore } from '../../application/ports/refresh-token-store.port';
import { REDIS_CLIENT } from './redis.provider';

/**
 * Redis-backed store of valid refresh-token identifiers.
 *
 * - `auth:refresh:<jti>` -> userId marks an active refresh token.
 * - `auth:refresh:user:<userId>` is a set of that subject's active jtis, used
 *   to revoke the whole family on reuse detection.
 *
 * {@link consume} uses `GETDEL` for an atomic claim-and-remove, so concurrent
 * refreshes with the same token cannot both succeed.
 */
@Injectable()
export class RedisRefreshTokenStore implements RefreshTokenStore {
  private static readonly PREFIX = 'auth:refresh:';
  private static readonly USER_PREFIX = 'auth:refresh:user:';

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async save(jti: string, userId: string, ttlSeconds: number): Promise<void> {
    const ttl = Math.max(1, ttlSeconds);
    await this.redis.set(this.key(jti), userId, 'EX', ttl);
    await this.redis.sadd(this.userKey(userId), jti);
    // Keep the family set alive at least as long as the longest-lived token.
    await this.redis.expire(this.userKey(userId), ttl);
  }

  async consume(jti: string): Promise<string | null> {
    const userId = await this.redis.getdel(this.key(jti));
    if (userId) {
      await this.redis.srem(this.userKey(userId), jti);
    }
    return userId;
  }

  async revoke(jti: string): Promise<void> {
    const userId = await this.redis.getdel(this.key(jti));
    if (userId) {
      await this.redis.srem(this.userKey(userId), jti);
    }
  }

  async revokeAllForUser(userId: string): Promise<void> {
    const jtis = await this.redis.smembers(this.userKey(userId));
    const pipeline = this.redis.pipeline();
    for (const jti of jtis) {
      pipeline.del(this.key(jti));
    }
    pipeline.del(this.userKey(userId));
    await pipeline.exec();
  }

  private key(jti: string): string {
    return `${RedisRefreshTokenStore.PREFIX}${jti}`;
  }

  private userKey(userId: string): string {
    return `${RedisRefreshTokenStore.USER_PREFIX}${userId}`;
  }
}
