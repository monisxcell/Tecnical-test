import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { UserProfileView } from '../../application/dto/user-profile.view';
import { UserCache } from '../../application/ports/user-cache.port';
import { APP_CONFIG, AppConfig } from '../config/configuration';
import { REDIS_CLIENT } from './redis.provider';

/**
 * Redis-backed cache-aside store for user profiles (architecture doc 5.5).
 * Entries carry a TTL so a missed invalidation cannot serve stale data forever.
 * Keys are namespaced to avoid collisions with other services sharing Redis.
 */
@Injectable()
export class RedisUserCache implements UserCache {
  private readonly ttlSeconds: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.ttlSeconds = config.cache.profileTtlSeconds;
  }

  private key(id: string): string {
    return `user:profile:${id}`;
  }

  async get(id: string): Promise<UserProfileView | null> {
    const raw = await this.redis.get(this.key(id));
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as UserProfileView;
    } catch {
      // Corrupt entry: drop it and behave as a miss.
      await this.redis.del(this.key(id));
      return null;
    }
  }

  async set(view: UserProfileView): Promise<void> {
    await this.redis.set(
      this.key(view.id),
      JSON.stringify(view),
      'EX',
      this.ttlSeconds,
    );
  }

  async invalidate(id: string): Promise<void> {
    await this.redis.del(this.key(id));
  }
}
