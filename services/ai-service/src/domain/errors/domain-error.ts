/**
 * Base class for domain errors. Framework-agnostic: the interface layer maps
 * these to transport-specific responses (HTTP status codes). Mirrors the
 * convention used across the other services (e.g. user-service).
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** The caller-supplied token could not be verified (signature/claims/expiry). */
export class InvalidTokenError extends DomainError {
  readonly code = 'INVALID_TOKEN';
  constructor(message = 'Token is invalid or expired') {
    super(message);
  }
}

/** A document/chunk submitted for ingestion is empty or malformed. */
export class InvalidDocumentError extends DomainError {
  readonly code = 'INVALID_DOCUMENT';
  constructor(reason: string) {
    super(`Invalid document: ${reason}`);
  }
}

/** A natural-language query was empty or exceeded the allowed size. */
export class InvalidQueryError extends DomainError {
  readonly code = 'INVALID_QUERY';
  constructor(reason: string) {
    super(`Invalid query: ${reason}`);
  }
}

/** The vector store (Qdrant) is unreachable or returned an error. */
export class VectorStoreUnavailableError extends DomainError {
  readonly code = 'VECTOR_STORE_UNAVAILABLE';
  constructor(message = 'The vector store is unavailable') {
    super(message);
  }
}

/** Anthropic Claude returned a rate-limit response after exhausting retries. */
export class LlmRateLimitedError extends DomainError {
  readonly code = 'LLM_RATE_LIMITED';
  constructor(message = 'The language model is rate limited, retry later') {
    super(message);
  }
}

/** Anthropic Claude timed out or is temporarily unavailable. */
export class LlmUnavailableError extends DomainError {
  readonly code = 'LLM_UNAVAILABLE';
  constructor(message = 'The language model is temporarily unavailable') {
    super(message);
  }
}

/** An upstream domain service (e.g. user-service) could not be reached. */
export class UpstreamServiceError extends DomainError {
  readonly code = 'UPSTREAM_SERVICE_ERROR';
  constructor(service: string, message: string) {
    super(`Upstream service "${service}" error: ${message}`);
  }
}
