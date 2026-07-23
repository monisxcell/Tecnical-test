import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies safe defaults for local compose', () => {
    const cfg = loadConfig({} as NodeJS.ProcessEnv);
    expect(cfg.port).toBe(3000);
    expect(cfg.services.auth).toBe('http://auth-service:3000');
    expect(cfg.services.ai).toBe('http://ai-service:3000');
    expect(cfg.cors.origin).toBe('http://localhost:4200');
    expect(cfg.throttle.limit).toBe(100);
    expect(cfg.throttle.authLimit).toBe(10);
    expect(cfg.throttle.aiLimit).toBe(20);
    expect(cfg.http.timeoutMs).toBe(5000);
    expect(cfg.http.retryableStatuses).toEqual([502, 503, 504]);
    expect(cfg.breaker.errorThresholdPercentage).toBe(50);
    expect(cfg.jwt.algorithm).toBe('HS256');
  });

  it('parses stricter auth/ai limits and a custom retryable status list', () => {
    const cfg = loadConfig({
      GATEWAY_AUTH_THROTTLE_LIMIT: '5',
      GATEWAY_AI_THROTTLE_LIMIT: '3',
      GATEWAY_RETRYABLE_STATUSES: '500, 503, notanumber, 700',
    } as NodeJS.ProcessEnv);
    expect(cfg.throttle.authLimit).toBe(5);
    expect(cfg.throttle.aiLimit).toBe(3);
    // Non-numeric / out-of-range entries are ignored.
    expect(cfg.http.retryableStatuses).toEqual([500, 503]);
  });

  it('falls back to default retryable statuses when the list is empty/invalid', () => {
    const cfg = loadConfig({
      GATEWAY_RETRYABLE_STATUSES: 'x, y',
    } as NodeJS.ProcessEnv);
    expect(cfg.http.retryableStatuses).toEqual([502, 503, 504]);
  });

  it('reads overrides from the environment', () => {
    const cfg = loadConfig({
      PORT: '4000',
      AUTH_SERVICE_URL: 'http://auth:9',
      USER_SERVICE_URL: 'http://user:9',
      ROLE_SERVICE_URL: 'http://role:9',
      AUDIT_SERVICE_URL: 'http://audit:9',
      AI_SERVICE_URL: 'http://ai:9',
      CORS_ORIGIN: 'http://app',
      GATEWAY_THROTTLE_TTL: '30',
      GATEWAY_THROTTLE_LIMIT: '10',
      GATEWAY_HTTP_TIMEOUT_MS: '2000',
      GATEWAY_HTTP_RETRIES: '3',
      GATEWAY_BREAKER_ERROR_THRESHOLD: '25',
      JWT_ALG: 'RS256',
      JWT_PUBLIC_KEY: 'pk',
    } as NodeJS.ProcessEnv);

    expect(cfg.port).toBe(4000);
    expect(cfg.services.user).toBe('http://user:9');
    expect(cfg.cors.origin).toBe('http://app');
    expect(cfg.throttle.ttlSeconds).toBe(30);
    expect(cfg.throttle.limit).toBe(10);
    expect(cfg.http.timeoutMs).toBe(2000);
    expect(cfg.http.retries).toBe(3);
    expect(cfg.breaker.errorThresholdPercentage).toBe(25);
    expect(cfg.jwt.algorithm).toBe('RS256');
    expect(cfg.jwt.publicKey).toBe('pk');
  });

  it('ignores invalid numeric and percentage values', () => {
    const cfg = loadConfig({
      PORT: 'abc',
      GATEWAY_BREAKER_ERROR_THRESHOLD: '250',
    } as NodeJS.ProcessEnv);
    expect(cfg.port).toBe(3000);
    expect(cfg.breaker.errorThresholdPercentage).toBe(50);
  });
});
