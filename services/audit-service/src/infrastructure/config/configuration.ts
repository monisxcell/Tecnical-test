/**
 * Central, typed view of the environment configuration. Reading env happens
 * only here (and in the composition root), keeping the rest of the code
 * framework/env-agnostic. No secrets are hardcoded.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  mongoUri: string;
  rabbitmqUrl: string;
  jwt: {
    algorithm: string;
    secret: string;
    publicKey?: string;
    issuer: string;
    audience: string;
  };
  authorization: {
    /** Roles (JWT `roles` claim) allowed to read the audit history. */
    readerRoles: string[];
  };
  consumer: {
    /** Max transient-failure retries before a message goes to the DLQ. */
    maxRetries: number;
    /** Base backoff (ms) for the first retry; doubles per attempt. */
    retryBackoffMs: number;
    /** Unacked message window per consumer (competing consumers, doc 5.5). */
    prefetch: number;
    /** Reject (-> DLQ) any consumed message larger than this (DoS guard). */
    maxMessageBytes: number;
    /** Max payload nesting depth; deeper levels are truncated (DoS guard). */
    maxPayloadDepth: number;
    /** Cap on the DLQ length to avoid unbounded poison-message accumulation. */
    dlqMaxLength: number;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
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
    mongoUri: env.MONGO_URI ?? 'mongodb://localhost:27017/audit',
    rabbitmqUrl: env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
    jwt: {
      // Must match auth-service's signing configuration so tokens verify.
      algorithm: env.JWT_ALG ?? 'HS256',
      secret: env.JWT_SECRET ?? '',
      publicKey: env.JWT_PUBLIC_KEY,
      issuer: env.JWT_ISSUER ?? 'auth-service',
      audience: env.JWT_AUDIENCE ?? 'usersystem',
    },
    authorization: {
      readerRoles: list(env.AUDIT_READER_ROLES, ['admin']),
    },
    consumer: {
      maxRetries: num(env.AUDIT_MAX_RETRIES, 5),
      retryBackoffMs: num(env.AUDIT_RETRY_BACKOFF_MS, 1000),
      prefetch: num(env.AUDIT_PREFETCH, 10),
      maxMessageBytes: num(env.AUDIT_MAX_MESSAGE_BYTES, 65536),
      maxPayloadDepth: num(env.AUDIT_MAX_PAYLOAD_DEPTH, 8),
      dlqMaxLength: num(env.AUDIT_DLQ_MAX_LENGTH, 10000),
    },
    throttle: {
      ttlSeconds: num(env.AUDIT_THROTTLE_TTL, 60),
      limit: num(env.AUDIT_THROTTLE_LIMIT, 60),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
