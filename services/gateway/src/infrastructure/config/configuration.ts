/**
 * Central, typed view of the environment configuration. Reading env happens
 * only here (and in the composition root), keeping the rest of the code
 * framework/env-agnostic. No secrets are hardcoded; every URL and limit has a
 * sensible default for local compose.
 */
export interface ServiceUrls {
  auth: string;
  user: string;
  role: string;
  audit: string;
  ai: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  redis: {
    host: string;
    port: number;
  };
  jwt: {
    algorithm: string;
    secret: string;
    publicKey?: string;
    issuer: string;
    audience: string;
  };
  cors: {
    origin: string;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
    /** Stricter bucket for the auth endpoints (brute-force / credential stuffing). */
    authTtlSeconds: number;
    authLimit: number;
    /** Stricter bucket for the costly AI endpoints. */
    aiTtlSeconds: number;
    aiLimit: number;
  };
  services: ServiceUrls;
  http: {
    timeoutMs: number;
    retries: number;
    retryBackoffMs: number;
    /** Downstream statuses treated as a failure (retryable + breaker-tripping). */
    retryableStatuses: number[];
  };
  breaker: {
    timeoutMs: number;
    errorThresholdPercentage: number;
    resetTimeoutMs: number;
    volumeThreshold: number;
  };
}

function num(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function pct(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : fallback;
}

function statusList(raw: string | undefined, fallback: number[]): number[] {
  if (!raw) {
    return fallback;
  }
  const parsed = raw
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n >= 100 && n <= 599);
  return parsed.length > 0 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  return {
    nodeEnv,
    port: num(env.PORT, 3000),
    redis: {
      host: env.REDIS_HOST ?? 'localhost',
      port: num(env.REDIS_PORT, 6379),
    },
    jwt: {
      // Must match auth-service's signing configuration so tokens verify.
      algorithm: env.JWT_ALG ?? 'HS256',
      secret: env.JWT_SECRET ?? '',
      publicKey: env.JWT_PUBLIC_KEY,
      issuer: env.JWT_ISSUER ?? 'auth-service',
      audience: env.JWT_AUDIENCE ?? 'usersystem',
    },
    cors: {
      origin: env.CORS_ORIGIN ?? 'http://localhost:4200',
    },
    throttle: {
      ttlSeconds: num(env.GATEWAY_THROTTLE_TTL, 60),
      limit: num(env.GATEWAY_THROTTLE_LIMIT, 100),
      authTtlSeconds: num(env.GATEWAY_AUTH_THROTTLE_TTL, 60),
      authLimit: num(env.GATEWAY_AUTH_THROTTLE_LIMIT, 10),
      aiTtlSeconds: num(env.GATEWAY_AI_THROTTLE_TTL, 60),
      aiLimit: num(env.GATEWAY_AI_THROTTLE_LIMIT, 20),
    },
    services: {
      auth: env.AUTH_SERVICE_URL ?? 'http://auth-service:3000',
      user: env.USER_SERVICE_URL ?? 'http://user-service:3000',
      role: env.ROLE_SERVICE_URL ?? 'http://role-service:3000',
      audit: env.AUDIT_SERVICE_URL ?? 'http://audit-service:3000',
      ai: env.AI_SERVICE_URL ?? 'http://ai-service:3000',
    },
    http: {
      timeoutMs: num(env.GATEWAY_HTTP_TIMEOUT_MS, 5000),
      retries: num(env.GATEWAY_HTTP_RETRIES, 2),
      retryBackoffMs: num(env.GATEWAY_HTTP_RETRY_BACKOFF_MS, 100),
      retryableStatuses: statusList(
        env.GATEWAY_RETRYABLE_STATUSES,
        [502, 503, 504],
      ),
    },
    breaker: {
      timeoutMs: num(env.GATEWAY_BREAKER_TIMEOUT_MS, 6000),
      errorThresholdPercentage: pct(env.GATEWAY_BREAKER_ERROR_THRESHOLD, 50),
      resetTimeoutMs: num(env.GATEWAY_BREAKER_RESET_MS, 10000),
      volumeThreshold: num(env.GATEWAY_BREAKER_VOLUME, 5),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
