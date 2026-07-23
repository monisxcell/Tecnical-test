import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies safe defaults when env is empty', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.postgres.host).toBe('localhost');
    expect(config.jwt.algorithm).toBe('HS256');
    expect(config.jwt.issuer).toBe('auth-service');
    expect(config.jwt.audience).toBe('usersystem');
    expect(config.cache.profileTtlSeconds).toBe(300);
    expect(config.authorization.adminRoles).toEqual(['admin']);
    expect(config.consumer.prefetch).toBe(10);
    // dev default -> schema auto-sync on
    expect(config.postgres.synchronize).toBe(true);
  });

  it('reads the provisioning consumer prefetch from env', () => {
    const config = loadConfig({
      USER_PROVISIONING_PREFETCH: '25',
    } as NodeJS.ProcessEnv);
    expect(config.consumer.prefetch).toBe(25);
  });

  it('parses a custom admin-role set from env (case-normalized)', () => {
    const config = loadConfig({
      USER_ADMIN_ROLES: 'Admin, Superuser , ',
    } as NodeJS.ProcessEnv);
    expect(config.authorization.adminRoles).toEqual(['admin', 'superuser']);
  });

  it('falls back to the default admin role on an empty list', () => {
    const config = loadConfig({
      USER_ADMIN_ROLES: ' , ',
    } as NodeJS.ProcessEnv);
    expect(config.authorization.adminRoles).toEqual(['admin']);
  });

  it('disables schema auto-sync in production', () => {
    const config = loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(config.postgres.synchronize).toBe(false);
  });

  it('reads throttle, cache and infra settings from env', () => {
    const config = loadConfig({
      USER_THROTTLE_TTL: '30',
      USER_THROTTLE_LIMIT: '3',
      USER_CACHE_TTL: '600',
      REDIS_HOST: 'redis',
      RABBITMQ_URL: 'amqp://x',
      JWT_SECRET: 's',
    } as NodeJS.ProcessEnv);
    expect(config.throttle).toEqual({ ttlSeconds: 30, limit: 3 });
    expect(config.cache.profileTtlSeconds).toBe(600);
    expect(config.redis.host).toBe('redis');
    expect(config.rabbitmqUrl).toBe('amqp://x');
    expect(config.jwt.secret).toBe('s');
  });

  it('falls back to defaults on invalid numeric values', () => {
    const config = loadConfig({
      PORT: 'abc',
      USER_CACHE_TTL: '-5',
    } as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.cache.profileTtlSeconds).toBe(300);
  });
});
