import { UserProfileView } from '../../application/dto/user-profile.view';
import { AppConfig } from '../config/configuration';
import { RedisUserCache } from './redis-user-cache';

const view: UserProfileView = {
  id: 'u-1',
  email: 'a@b.com',
  name: 'Ada L',
  active: true,
  createdAt: '2026-07-21T10:00:00.000Z',
  updatedAt: '2026-07-21T10:00:00.000Z',
};

function makeCache() {
  const redis = {
    get: jest.fn(),
    set: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(1),
  };
  const config = { cache: { profileTtlSeconds: 300 } } as AppConfig;
  const cache = new RedisUserCache(redis as never, config);
  return { cache, redis };
}

describe('RedisUserCache', () => {
  it('returns null on a miss', async () => {
    const { cache, redis } = makeCache();
    redis.get.mockResolvedValue(null);
    expect(await cache.get('u-1')).toBeNull();
    expect(redis.get).toHaveBeenCalledWith('user:profile:u-1');
  });

  it('parses a stored view on a hit', async () => {
    const { cache, redis } = makeCache();
    redis.get.mockResolvedValue(JSON.stringify(view));
    expect(await cache.get('u-1')).toEqual(view);
  });

  it('drops and misses on a corrupt entry', async () => {
    const { cache, redis } = makeCache();
    redis.get.mockResolvedValue('{not-json');
    expect(await cache.get('u-1')).toBeNull();
    expect(redis.del).toHaveBeenCalledWith('user:profile:u-1');
  });

  it('sets with the configured TTL', async () => {
    const { cache, redis } = makeCache();
    await cache.set(view);
    expect(redis.set).toHaveBeenCalledWith(
      'user:profile:u-1',
      JSON.stringify(view),
      'EX',
      300,
    );
  });

  it('invalidates by key', async () => {
    const { cache, redis } = makeCache();
    await cache.invalidate('u-1');
    expect(redis.del).toHaveBeenCalledWith('user:profile:u-1');
  });
});
