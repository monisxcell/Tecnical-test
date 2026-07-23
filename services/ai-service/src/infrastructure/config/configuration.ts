/**
 * Central, typed view of the environment configuration. Reading env happens
 * only here (and in the composition root), keeping the rest of the code
 * framework/env-agnostic. No secrets are hardcoded; the Anthropic API key is
 * read from the environment and never logged.
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  jwt: {
    algorithm: string;
    secret: string;
    publicKey?: string;
    issuer: string;
    audience: string;
  };
  qdrant: {
    url: string;
    collection: string;
    apiKey?: string;
  };
  authorization: {
    /** Roles (from the JWT `roles` claim) allowed to ingest into the KB. */
    ingestRoles: string[];
  };
  anthropic: {
    apiKey: string;
    model: string;
    maxTokens: number;
    timeoutMs: number;
    maxRetries: number;
    retryBackoffMs: number;
  };
  embeddings: {
    model: string;
    dimension: number;
  };
  userService: {
    baseUrl: string;
    timeoutMs: number;
  };
  rag: {
    topK: number;
    minScore: number;
    maxContextChars: number;
    maxQueryChars: number;
    chunkSize: number;
    chunkOverlap: number;
    maxDocuments: number;
    /** Hard cap on total chunks accepted in a single ingest request. */
    maxChunksPerRequest: number;
    maxUsers: number;
  };
  cost: {
    inputPerMillionUsd: number;
    outputPerMillionUsd: number;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
  };
  ingestThrottle: {
    ttlSeconds: number;
    limit: number;
  };
}

/** Embedding models allowed to be loaded. Restricting the source guards against
 *  pulling untrusted model weights through the transformers pipeline. */
export const ALLOWED_EMBEDDING_MODELS: readonly string[] = [
  'Xenova/all-MiniLM-L6-v2',
  'Xenova/all-MiniLM-L12-v2',
];

function num(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function posNum(raw: string | undefined, fallback: number): number {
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
  const isProduction = nodeEnv === 'production';

  const embeddingModel = env.AI_EMBEDDING_MODEL ?? 'Xenova/all-MiniLM-L6-v2';
  if (!ALLOWED_EMBEDDING_MODELS.includes(embeddingModel)) {
    // Fail-closed at startup: never load a model outside the trusted allowlist.
    throw new Error(
      `AI_EMBEDDING_MODEL "${embeddingModel}" is not allowed. ` +
        `Allowed models: ${ALLOWED_EMBEDDING_MODELS.join(', ')}`,
    );
  }

  const qdrantApiKey = env.QDRANT_API_KEY || undefined;
  if (isProduction && !qdrantApiKey) {
    // Fail-closed: an unauthenticated Qdrant must not be used in production.
    throw new Error(
      'QDRANT_API_KEY is required in production (Qdrant must be authenticated)',
    );
  }

  return {
    nodeEnv,
    port: posNum(env.PORT, 3000),
    jwt: {
      // Must match auth-service's signing configuration so tokens verify.
      algorithm: env.JWT_ALG ?? 'HS256',
      secret: env.JWT_SECRET ?? '',
      publicKey: env.JWT_PUBLIC_KEY,
      issuer: env.JWT_ISSUER ?? 'auth-service',
      audience: env.JWT_AUDIENCE ?? 'usersystem',
    },
    qdrant: {
      url: env.QDRANT_URL ?? 'http://localhost:6333',
      collection: env.QDRANT_COLLECTION ?? 'knowledge_base',
      apiKey: qdrantApiKey,
    },
    authorization: {
      // Roles allowed to ingest into the knowledge base (case-insensitive).
      ingestRoles: list(env.AI_INGEST_ROLES, ['admin']),
    },
    anthropic: {
      apiKey: env.ANTHROPIC_API_KEY ?? '',
      model: env.ANTHROPIC_MODEL ?? 'claude-opus-4-8',
      maxTokens: posNum(env.ANTHROPIC_MAX_TOKENS, 1024),
      timeoutMs: posNum(env.ANTHROPIC_TIMEOUT_MS, 30000),
      maxRetries: posNum(env.ANTHROPIC_MAX_RETRIES, 2),
      retryBackoffMs: posNum(env.ANTHROPIC_RETRY_BACKOFF_MS, 500),
    },
    embeddings: {
      model: embeddingModel,
      dimension: posNum(env.AI_EMBEDDING_DIM, 384),
    },
    userService: {
      baseUrl: env.USER_SERVICE_URL ?? 'http://user-service:3000',
      timeoutMs: posNum(env.AI_USER_SERVICE_TIMEOUT_MS, 5000),
    },
    rag: {
      topK: posNum(env.AI_RAG_TOP_K, 5),
      minScore: num(env.AI_RAG_MIN_SCORE, 0.3),
      maxContextChars: posNum(env.AI_RAG_MAX_CONTEXT_CHARS, 6000),
      maxQueryChars: posNum(env.AI_RAG_MAX_QUERY_CHARS, 2000),
      chunkSize: posNum(env.AI_CHUNK_SIZE, 800),
      chunkOverlap: num(env.AI_CHUNK_OVERLAP, 100),
      maxDocuments: posNum(env.AI_MAX_DOCUMENTS, 20),
      maxChunksPerRequest: posNum(env.AI_MAX_CHUNKS_PER_REQUEST, 500),
      maxUsers: posNum(env.AI_REPORT_MAX_USERS, 200),
    },
    cost: {
      inputPerMillionUsd: num(env.AI_INPUT_COST_PER_MTOK, 5),
      outputPerMillionUsd: num(env.AI_OUTPUT_COST_PER_MTOK, 25),
    },
    throttle: {
      ttlSeconds: posNum(env.AI_THROTTLE_TTL, 60),
      limit: posNum(env.AI_THROTTLE_LIMIT, 20),
    },
    // Stricter, dedicated limit for the costly /ingest endpoint.
    ingestThrottle: {
      ttlSeconds: posNum(env.AI_INGEST_THROTTLE_TTL, 60),
      limit: posNum(env.AI_INGEST_THROTTLE_LIMIT, 5),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
