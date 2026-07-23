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
    publicKey?: string;
    issuer: string;
    audience: string;
  };
  cache: {
    profileTtlSeconds: number;
  };
  authorization: {
    adminRoles: string[];
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
  };
  consumer: {
    prefetch: number;
  };
}

function num(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function list(raw: string | undefined, fallback: string[]): string[] {
  if (!raw) {
    return fallback;
  }
  const parsed = raw
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter((v) => v.length > 0);
  return parsed.length > 0 ? parsed : fallback;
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
      // Must match auth-service's signing configuration so tokens verify.
      algorithm: env.JWT_ALG ?? 'HS256',
      secret: env.JWT_SECRET ?? '',
      publicKey: env.JWT_PUBLIC_KEY,
      issuer: env.JWT_ISSUER ?? 'auth-service',
      audience: env.JWT_AUDIENCE ?? 'usersystem',
    },
    cache: {
      profileTtlSeconds: num(env.USER_CACHE_TTL, 300),
    },
    authorization: {
      // Roles (from the JWT `roles` claim) that may manage any user profile.
      adminRoles: list(env.USER_ADMIN_ROLES, ['admin']),
    },
    throttle: {
      ttlSeconds: num(env.USER_THROTTLE_TTL, 60),
      limit: num(env.USER_THROTTLE_LIMIT, 20),
    },
    consumer: {
      // Bounded unacked window for the profile-provisioning consumer
      // (competing consumers, architecture doc 5.5).
      prefetch: num(env.USER_PROVISIONING_PREFETCH, 10),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
