import { Inject, Injectable } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.provider';

/**
 * Shape returned by {@link ThrottlerStorage.increment}. Declared locally because
 * `@nestjs/throttler` does not re-export the record interface from its entry
 * point; it is structurally identical.
 */
interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
}

/**
 * Redis-backed {@link ThrottlerStorage}. Counters live in Redis (INCR + PEXPIRE)
 * so the edge rate limit is shared across all gateway instances rather than
 * being per-process (architecture doc 5.3). The window is a fixed counter with a
 * TTL: the first hit on a key sets the expiry, subsequent hits increment until
 * it expires.
 *
 * `@nestjs/throttler` calls `increment(key, ttl)` with `ttl` in milliseconds and
 * expects `timeToExpire` in seconds (used for the `Retry-After` header).
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly prefix = 'gw:throttle:';

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async increment(key: string, ttl: number): Promise<ThrottlerStorageRecord> {
    const redisKey = `${this.prefix}${key}`;

    const results = await this.redis
      .multi()
      .incr(redisKey)
      .pttl(redisKey)
      .exec();

    const totalHits = this.readNumber(results, 0, 1);
    // Fall back to -1 (no expiry) so a missing/errored PTTL still forces us to
    // (re)attach the TTL below rather than leaving a key that never expires.
    let pttl = this.readNumber(results, 1, -1);

    // pttl < 0 means the key exists without an expiry (this was the first hit
    // in the window); attach the TTL now.
    if (pttl < 0) {
      await this.redis.pexpire(redisKey, ttl);
      pttl = ttl;
    }

    return {
      totalHits,
      timeToExpire: Math.ceil(pttl / 1000),
    };
  }

  private readNumber(
    results: [Error | null, unknown][] | null,
    index: number,
    fallback: number,
  ): number {
    const entry = results?.[index];
    if (!entry || entry[0]) {
      return fallback;
    }
    const value = Number(entry[1]);
    return Number.isFinite(value) ? value : fallback;
  }
}
