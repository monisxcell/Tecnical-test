import { RedisThrottlerStorage } from './redis-throttler.storage';

/** Minimal in-memory Redis fake supporting multi/incr/pttl/pexpire. */
class FakeRedis {
  private store = new Map<string, { value: number; expiresAt: number | null }>();

  multi() {
    const ops: (() => [null, unknown])[] = [];
    const chain = {
      incr: (key: string) => {
        ops.push(() => {
          const entry = this.store.get(key) ?? { value: 0, expiresAt: null };
          entry.value += 1;
          this.store.set(key, entry);
          return [null, entry.value];
        });
        return chain;
      },
      pttl: (key: string) => {
        ops.push(() => {
          const entry = this.store.get(key);
          if (!entry) return [null, -2];
          if (entry.expiresAt === null) return [null, -1];
          return [null, entry.expiresAt - Date.now()];
        });
        return chain;
      },
      exec: async () => ops.map((op) => op()),
    };
    return chain;
  }

  async pexpire(key: string, ttl: number) {
    const entry = this.store.get(key);
    if (entry) entry.expiresAt = Date.now() + ttl;
    return 1;
  }
}

describe('RedisThrottlerStorage', () => {
  it('sets a TTL on the first hit and reports it in seconds', async () => {
    const redis = new FakeRedis();
    const storage = new RedisThrottlerStorage(redis as never);

    const first = await storage.increment('1.2.3.4', 60000);
    expect(first.totalHits).toBe(1);
    expect(first.timeToExpire).toBe(60);
  });

  it('increments the counter within the same window', async () => {
    const redis = new FakeRedis();
    const storage = new RedisThrottlerStorage(redis as never);

    await storage.increment('ip', 60000);
    const second = await storage.increment('ip', 60000);

    expect(second.totalHits).toBe(2);
    expect(second.timeToExpire).toBeGreaterThan(0);
    expect(second.timeToExpire).toBeLessThanOrEqual(60);
  });

  it('falls back to defaults when a multi result is missing or errored', async () => {
    const redis = {
      multi: () => ({
        incr: () => redis.multi(),
        pttl: () => redis.multi(),
        exec: async () => [
          [new Error('fail'), null],
          null,
        ],
      }),
      pexpire: jest.fn().mockResolvedValue(1),
    };
    const storage = new RedisThrottlerStorage(redis as never);

    const result = await storage.increment('ip', 5000);
    // incr errored -> fallback totalHits 1; pttl missing -> fallback ttl -> pexpire path
    expect(result.totalHits).toBe(1);
    expect(redis.pexpire).toHaveBeenCalled();
    expect(result.timeToExpire).toBe(5);
  });
});
