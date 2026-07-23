import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies sensible defaults with an empty environment', () => {
    const cfg = loadConfig({} as NodeJS.ProcessEnv);
    expect(cfg.port).toBe(3000);
    expect(cfg.anthropic.model).toBe('claude-opus-4-8');
    expect(cfg.embeddings.model).toBe('Xenova/all-MiniLM-L6-v2');
    expect(cfg.embeddings.dimension).toBe(384);
    expect(cfg.qdrant.collection).toBe('knowledge_base');
    expect(cfg.rag.topK).toBe(5);
    expect(cfg.userService.baseUrl).toBe('http://user-service:3000');
    // Hardened anti-DoS defaults for ingestion.
    expect(cfg.rag.maxDocuments).toBe(20);
    expect(cfg.rag.maxChunksPerRequest).toBe(500);
    // Curator role required to ingest (C1), case-insensitive default.
    expect(cfg.authorization.ingestRoles).toEqual(['admin']);
    // Dedicated stricter ingest throttle.
    expect(cfg.ingestThrottle.limit).toBe(5);
  });

  it('parses a custom ingest role allowlist (lower-cased)', () => {
    const cfg = loadConfig({
      AI_INGEST_ROLES: 'Admin, Curator',
    } as NodeJS.ProcessEnv);
    expect(cfg.authorization.ingestRoles).toEqual(['admin', 'curator']);
  });

  it('rejects an embedding model outside the allowlist (A1 fail-closed)', () => {
    expect(() =>
      loadConfig({ AI_EMBEDDING_MODEL: 'evil/untrusted-model' } as NodeJS.ProcessEnv),
    ).toThrow(/not allowed/);
  });

  it('accepts an allowlisted embedding model', () => {
    const cfg = loadConfig({
      AI_EMBEDDING_MODEL: 'Xenova/all-MiniLM-L12-v2',
    } as NodeJS.ProcessEnv);
    expect(cfg.embeddings.model).toBe('Xenova/all-MiniLM-L12-v2');
  });

  it('requires QDRANT_API_KEY in production (M4 fail-closed)', () => {
    expect(() =>
      loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toThrow(/QDRANT_API_KEY is required/);
  });

  it('boots in production when the Qdrant key is present', () => {
    const cfg = loadConfig({
      NODE_ENV: 'production',
      QDRANT_API_KEY: 'secret',
    } as NodeJS.ProcessEnv);
    expect(cfg.qdrant.apiKey).toBe('secret');
  });

  it('reads the model id and API key from the environment', () => {
    const cfg = loadConfig({
      ANTHROPIC_MODEL: 'claude-opus-4-8',
      ANTHROPIC_API_KEY: 'sk-test',
      AI_EMBEDDING_DIM: '768',
      AI_RAG_TOP_K: '8',
    } as NodeJS.ProcessEnv);
    expect(cfg.anthropic.model).toBe('claude-opus-4-8');
    expect(cfg.anthropic.apiKey).toBe('sk-test');
    expect(cfg.embeddings.dimension).toBe(768);
    expect(cfg.rag.topK).toBe(8);
  });

  it('falls back to defaults for non-numeric or non-positive overrides', () => {
    const cfg = loadConfig({
      PORT: 'not-a-number',
      AI_RAG_TOP_K: '0',
    } as NodeJS.ProcessEnv);
    expect(cfg.port).toBe(3000);
    expect(cfg.rag.topK).toBe(5);
  });

  it('allows zero for signed numeric settings like min score', () => {
    const cfg = loadConfig({ AI_RAG_MIN_SCORE: '0' } as NodeJS.ProcessEnv);
    expect(cfg.rag.minScore).toBe(0);
  });
});
