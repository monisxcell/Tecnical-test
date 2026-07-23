/**
 * Central, typed view of the environment configuration. Reading env happens
 * only here (and in the composition root), keeping the rest of the code
 * framework/env-agnostic. No secrets are hardcoded.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  postgres: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    synchronize: boolean;
  };
  redis: {
    host: string;
    port: number;
  };
  rabbitmqUrl: string;
  jwt: {
    algorithm: string;
    secret: string;
    accessTtlSeconds: number;
    refreshTtlSeconds: number;
    issuer: string;
    audience: string;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
  };
  roleService: {
    url: string;
    internalApiKey: string;
    timeoutMs: number;
  };
}

function parseDurationToSeconds(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const match = /^(\d+)\s*(s|m|h|d)?$/i.exec(trimmed);
  if (!match) {
    const n = Number(trimmed);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }
  const value = Number(match[1]);
  const unit = (match[2] ?? 's').toLowerCase();
  const factor = { s: 1, m: 60, h: 3600, d: 86400 }[unit] ?? 1;
  return value * factor;
}

function num(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  return {
    nodeEnv,
    port: num(env.PORT, 3000),
    postgres: {
      host: env.POSTGRES_HOST ?? 'localhost',
      port: num(env.POSTGRES_PORT, 5432),
      user: env.POSTGRES_USER ?? 'app',
      password: env.POSTGRES_PASSWORD ?? '',
      database: env.POSTGRES_DB ?? 'usersystem',
      // Auto-sync schema (creates schema + tables) for local dev. Opt-in via
      // DB_SYNCHRONIZE for the dockerized demo; production otherwise uses migrations.
      synchronize: env.DB_SYNCHRONIZE === 'true' || nodeEnv !== 'production',
    },
    redis: {
      host: env.REDIS_HOST ?? 'localhost',
      port: num(env.REDIS_PORT, 6379),
    },
    rabbitmqUrl: env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
    jwt: {
      algorithm: env.JWT_ALG ?? 'HS256',
      secret: env.JWT_SECRET ?? '',
      accessTtlSeconds: parseDurationToSeconds(env.JWT_EXPIRES_IN, 3600),
      refreshTtlSeconds: parseDurationToSeconds(
        env.JWT_REFRESH_EXPIRES_IN,
        60 * 60 * 24 * 7,
      ),
      issuer: env.JWT_ISSUER ?? 'auth-service',
      audience: env.JWT_AUDIENCE ?? 'usersystem',
    },
    throttle: {
      ttlSeconds: num(env.LOGIN_THROTTLE_TTL, 60),
      limit: num(env.LOGIN_THROTTLE_LIMIT, 5),
    },
    roleService: {
      // Internal service-to-service endpoint used to resolve a user's roles for
      // the JWT `roles` claim. Kept off the critical path (short timeout).
      url: env.ROLE_SERVICE_URL ?? 'http://role-service:3000',
      internalApiKey: env.INTERNAL_API_KEY ?? '',
      timeoutMs: num(env.ROLE_SERVICE_TIMEOUT_MS, 2000),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
