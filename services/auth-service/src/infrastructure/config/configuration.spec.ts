import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies safe defaults when env is empty', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.postgres.host).toBe('localhost');
    expect(config.jwt.algorithm).toBe('HS256');
    expect(config.jwt.accessTtlSeconds).toBe(3600);
    // dev default -> schema auto-sync on
    expect(config.postgres.synchronize).toBe(true);
  });

  it('parses duration strings like "3600s", "15m", "7d"', () => {
    expect(
      loadConfig({ JWT_EXPIRES_IN: '3600s' } as NodeJS.ProcessEnv).jwt
        .accessTtlSeconds,
    ).toBe(3600);
    expect(
      loadConfig({ JWT_EXPIRES_IN: '15m' } as NodeJS.ProcessEnv).jwt
        .accessTtlSeconds,
    ).toBe(900);
    expect(
      loadConfig({ JWT_REFRESH_EXPIRES_IN: '7d' } as NodeJS.ProcessEnv).jwt
        .refreshTtlSeconds,
    ).toBe(604800);
  });

  it('falls back to default on unparseable duration', () => {
    expect(
      loadConfig({ JWT_EXPIRES_IN: 'not-a-time' } as NodeJS.ProcessEnv).jwt
        .accessTtlSeconds,
    ).toBe(3600);
  });

  it('disables schema auto-sync in production', () => {
    const config = loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(config.postgres.synchronize).toBe(false);
  });

  it('reads throttle and infra settings from env', () => {
    const config = loadConfig({
      LOGIN_THROTTLE_TTL: '30',
      LOGIN_THROTTLE_LIMIT: '3',
      REDIS_HOST: 'redis',
      RABBITMQ_URL: 'amqp://x',
    } as NodeJS.ProcessEnv);
    expect(config.throttle).toEqual({ ttlSeconds: 30, limit: 3 });
    expect(config.redis.host).toBe('redis');
    expect(config.rabbitmqUrl).toBe('amqp://x');
  });

  it('defaults role-service resolution settings', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.roleService.url).toBe('http://role-service:3000');
    expect(config.roleService.internalApiKey).toBe('');
    expect(config.roleService.timeoutMs).toBe(2000);
  });

  it('reads role-service resolution settings from env', () => {
    const config = loadConfig({
      ROLE_SERVICE_URL: 'http://role:3000',
      INTERNAL_API_KEY: 'shared-secret',
      ROLE_SERVICE_TIMEOUT_MS: '1500',
    } as NodeJS.ProcessEnv);
    expect(config.roleService).toEqual({
      url: 'http://role:3000',
      internalApiKey: 'shared-secret',
      timeoutMs: 1500,
    });
  });
});
