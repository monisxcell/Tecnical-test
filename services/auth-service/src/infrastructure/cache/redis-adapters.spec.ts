import Redis from 'ioredis';
import { RedisRefreshTokenStore } from './redis-refresh-token-store';
import { RedisTokenDenylist } from './redis-token-denylist';

/** Minimal in-memory Redis double covering the commands used here. */
class FakeRedis {
  store = new Map<string, string>();
  sets = new Map<string, Set<string>>();

  set = jest.fn(async (key: string, value: string) => {
    this.store.set(key, value);
    return 'OK';
  });
  get = jest.fn(async (key: string) => this.store.get(key) ?? null);
  getdel = jest.fn(async (key: string) => {
    const v = this.store.get(key) ?? null;
    this.store.delete(key);
    return v;
  });
  exists = jest.fn(async (key: string) => (this.store.has(key) ? 1 : 0));
  del = jest.fn(async (key: string) => (this.store.delete(key) ? 1 : 0));
  expire = jest.fn(async () => 1);
  sadd = jest.fn(async (key: string, member: string) => {
    const s = this.sets.get(key) ?? new Set<string>();
    s.add(member);
    this.sets.set(key, s);
    return 1;
  });
  srem = jest.fn(async (key: string, member: string) => {
    this.sets.get(key)?.delete(member);
    return 1;
  });
  smembers = jest.fn(async (key: string) => [...(this.sets.get(key) ?? [])]);
  pipeline = jest.fn(() => {
    const ops: Array<() => void> = [];
    const chain = {
      del: (key: string) => {
        ops.push(() => this.store.delete(key));
        return chain;
      },
      exec: async () => {
        ops.forEach((op) => op());
        return [];
      },
    };
    return chain;
  });
}

describe('RedisTokenDenylist', () => {
  it('stores a jti with an EXPIRE and reports it as revoked', async () => {
    const redis = new FakeRedis();
    const denylist = new RedisTokenDenylist(redis as unknown as Redis);

    await denylist.revoke('jti-1', 120);
    expect(redis.set).toHaveBeenCalledWith(
      'auth:denylist:jti-1',
      '1',
      'EX',
      120,
    );
    await expect(denylist.isRevoked('jti-1')).resolves.toBe(true);
    await expect(denylist.isRevoked('jti-x')).resolves.toBe(false);
  });

  it('clamps non-positive TTL to at least 1s', async () => {
    const redis = new FakeRedis();
    const denylist = new RedisTokenDenylist(redis as unknown as Redis);
    await denylist.revoke('jti-2', 0);
    expect(redis.set).toHaveBeenCalledWith('auth:denylist:jti-2', '1', 'EX', 1);
  });
});

describe('RedisRefreshTokenStore', () => {
  it('saves a jti and tracks it in the per-user family set', async () => {
    const redis = new FakeRedis();
    const store = new RedisRefreshTokenStore(redis as unknown as Redis);

    await store.save('jti-1', 'user-1', 100);
    expect(redis.set).toHaveBeenCalledWith(
      'auth:refresh:jti-1',
      'user-1',
      'EX',
      100,
    );
    expect(redis.sadd).toHaveBeenCalledWith('auth:refresh:user:user-1', 'jti-1');
    expect(redis.expire).toHaveBeenCalledWith('auth:refresh:user:user-1', 100);
  });

  it('consume atomically returns the owner and removes the jti (GETDEL)', async () => {
    const redis = new FakeRedis();
    const store = new RedisRefreshTokenStore(redis as unknown as Redis);
    await store.save('jti-1', 'user-1', 100);

    await expect(store.consume('jti-1')).resolves.toBe('user-1');
    expect(redis.getdel).toHaveBeenCalledWith('auth:refresh:jti-1');
    expect(redis.srem).toHaveBeenCalledWith('auth:refresh:user:user-1', 'jti-1');
    // second consume finds nothing
    await expect(store.consume('jti-1')).resolves.toBeNull();
  });

  it('revoke removes a single jti', async () => {
    const redis = new FakeRedis();
    const store = new RedisRefreshTokenStore(redis as unknown as Redis);
    await store.save('jti-1', 'user-1', 100);

    await store.revoke('jti-1');
    expect(redis.getdel).toHaveBeenCalledWith('auth:refresh:jti-1');
    await expect(store.consume('jti-1')).resolves.toBeNull();
  });

  it('revokeAllForUser deletes every jti in the family and the set', async () => {
    const redis = new FakeRedis();
    const store = new RedisRefreshTokenStore(redis as unknown as Redis);
    await store.save('jti-1', 'user-1', 100);
    await store.save('jti-2', 'user-1', 100);

    await store.revokeAllForUser('user-1');

    expect(redis.smembers).toHaveBeenCalledWith('auth:refresh:user:user-1');
    await expect(store.consume('jti-1')).resolves.toBeNull();
    await expect(store.consume('jti-2')).resolves.toBeNull();
  });
});
