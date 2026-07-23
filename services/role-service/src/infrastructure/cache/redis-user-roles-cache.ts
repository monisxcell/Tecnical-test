import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { RoleView } from '../../application/dto/role.view';
import { UserRolesCache } from '../../application/ports/user-roles-cache.port';
import { APP_CONFIG, AppConfig } from '../config/configuration';
import { REDIS_CLIENT } from './redis.provider';

/**
 * Redis-backed cache-aside store for the set of roles assigned to a user
 * (architecture doc 5.5). Entries carry a TTL so a missed invalidation cannot
 * serve stale authorization data forever. Keys are namespaced to avoid
 * collisions with other services sharing Redis.
 */
@Injectable()
export class RedisUserRolesCache implements UserRolesCache {
  private readonly ttlSeconds: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.ttlSeconds = config.cache.userRolesTtlSeconds;
  }

  private key(userId: string): string {
    return `role:user-roles:${userId}`;
  }

  async get(userId: string): Promise<RoleView[] | null> {
    const raw = await this.redis.get(this.key(userId));
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as RoleView[];
    } catch {
      // Corrupt entry: drop it and behave as a miss.
      await this.redis.del(this.key(userId));
      return null;
    }
  }

  async set(userId: string, roles: RoleView[]): Promise<void> {
    await this.redis.set(
      this.key(userId),
      JSON.stringify(roles),
      'EX',
      this.ttlSeconds,
    );
  }

  async invalidate(userId: string): Promise<void> {
    await this.redis.del(this.key(userId));
  }
}
