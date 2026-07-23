import { RoleView } from '../../application/dto/role.view';
import { AppConfig } from '../config/configuration';
import { RedisUserRolesCache } from './redis-user-roles-cache';

const config = { cache: { userRolesTtlSeconds: 120 } } as AppConfig;

const views: RoleView[] = [
  {
    id: 'r-1',
    name: 'editor',
    description: '',
    permissions: ['user:read'],
    createdAt: '2026-07-21T10:00:00.000Z',
    updatedAt: '2026-07-21T10:00:00.000Z',
  },
];

describe('RedisUserRolesCache', () => {
  const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
  const sut = new RedisUserRolesCache(redis as never, config);

  afterEach(() => jest.clearAllMocks());

  it('returns null on a miss', async () => {
    redis.get.mockResolvedValueOnce(null);
    expect(await sut.get('u-1')).toBeNull();
    expect(redis.get).toHaveBeenCalledWith('role:user-roles:u-1');
  });

  it('parses a hit', async () => {
    redis.get.mockResolvedValueOnce(JSON.stringify(views));
    expect(await sut.get('u-1')).toEqual(views);
  });

  it('drops and misses on a corrupt entry', async () => {
    redis.get.mockResolvedValueOnce('{not-json');
    expect(await sut.get('u-1')).toBeNull();
    expect(redis.del).toHaveBeenCalledWith('role:user-roles:u-1');
  });

  it('sets with the configured TTL', async () => {
    await sut.set('u-1', views);
    expect(redis.set).toHaveBeenCalledWith(
      'role:user-roles:u-1',
      JSON.stringify(views),
      'EX',
      120,
    );
  });

  it('invalidates a key', async () => {
    await sut.invalidate('u-1');
    expect(redis.del).toHaveBeenCalledWith('role:user-roles:u-1');
  });
});
