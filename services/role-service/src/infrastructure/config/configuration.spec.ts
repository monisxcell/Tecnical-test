import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies safe defaults when env is empty', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.postgres.host).toBe('localhost');
    expect(config.jwt.algorithm).toBe('HS256');
    expect(config.jwt.issuer).toBe('auth-service');
    expect(config.jwt.audience).toBe('usersystem');
    expect(config.authorization.adminRoles).toEqual(['admin']);
    expect(config.cache.userRolesTtlSeconds).toBe(120);
    // Fail-closed default: no shared secret configured.
    expect(config.internal.apiKey).toBe('');
    expect(config.postgres.synchronize).toBe(true);
  });

  it('reads the internal API key from env', () => {
    const config = loadConfig({
      INTERNAL_API_KEY: 'shared-secret',
    } as NodeJS.ProcessEnv);
    expect(config.internal.apiKey).toBe('shared-secret');
  });

  it('disables schema auto-sync in production', () => {
    const config = loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(config.postgres.synchronize).toBe(false);
  });

  it('reads throttle, cache, admin roles and infra settings from env', () => {
    const config = loadConfig({
      ROLE_THROTTLE_TTL: '30',
      ROLE_THROTTLE_LIMIT: '3',
      ROLE_CACHE_TTL: '600',
      ROLE_ADMIN_ROLES: 'admin, superuser ,',
      REDIS_HOST: 'redis',
      RABBITMQ_URL: 'amqp://x',
      JWT_SECRET: 's',
    } as NodeJS.ProcessEnv);
    expect(config.throttle).toEqual({ ttlSeconds: 30, limit: 3 });
    expect(config.cache.userRolesTtlSeconds).toBe(600);
    expect(config.authorization.adminRoles).toEqual(['admin', 'superuser']);
    expect(config.redis.host).toBe('redis');
    expect(config.rabbitmqUrl).toBe('amqp://x');
    expect(config.jwt.secret).toBe('s');
  });

  it('falls back to defaults on invalid numeric values and empty admin list', () => {
    const config = loadConfig({
      PORT: 'abc',
      ROLE_CACHE_TTL: '-5',
      ROLE_ADMIN_ROLES: ' , ',
    } as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.cache.userRolesTtlSeconds).toBe(120);
    expect(config.authorization.adminRoles).toEqual(['admin']);
  });
});
