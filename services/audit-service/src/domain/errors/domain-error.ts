/**
 * Base class for domain errors. Framework-agnostic: the interface layer
 * maps these to transport-specific responses (HTTP status codes, ack/nack).
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * The incoming message does not satisfy the domain-event contract (section
 * 3.2). This is a permanent, non-retryable failure: a malformed/poison message
 * must go straight to the dead-letter queue instead of being retried forever.
 */
export class MalformedEventError extends DomainError {
  readonly code = 'MALFORMED_EVENT';
  constructor(reason: string) {
    super(`Malformed domain event: ${reason}`);
  }
}

/** Requested audit record does not exist. */
export class AuditRecordNotFoundError extends DomainError {
  readonly code = 'AUDIT_RECORD_NOT_FOUND';
  constructor(eventId: string) {
    super(`Audit record "${eventId}" was not found`);
  }
}

/** The bearer token failed local verification (signature/claims). */
export class InvalidTokenError extends DomainError {
  readonly code = 'INVALID_TOKEN';
  constructor(message = 'Token is invalid or expired') {
    super(message);
  }
}
