import { MalformedEventError } from '../errors/domain-error';
import {
  DEFAULT_MAX_PAYLOAD_DEPTH,
  sanitizePayload,
} from '../services/payload-sanitizer';

export interface FromEnvelopeOptions {
  /** Max payload nesting depth; deeper content is truncated (DoS guard). */
  maxPayloadDepth?: number;
}

export interface AuditRecordProps {
  eventId: string;
  eventType: string;
  occurredAt: Date;
  producer: string;
  version: number;
  actorUserId: string | null;
  actorIp: string | null;
  payload: Record<string, unknown>;
  traceId: string | null;
  recordedAt: Date;
}

/**
 * Immutable audit record: the normalized, append-only document persisted for
 * every domain event (architecture doc 4.1 / 4.3). The entity is pure TypeScript
 * with no framework or persistence concerns.
 *
 * The static factory {@link fromEnvelope} enforces the event contract (section
 * 3.2). A payload that violates it raises {@link MalformedEventError}, a
 * permanent failure the consumer routes to the dead-letter queue rather than
 * retrying.
 */
export class AuditRecord {
  private constructor(private readonly props: AuditRecordProps) {}

  get eventId(): string {
    return this.props.eventId;
  }
  get eventType(): string {
    return this.props.eventType;
  }
  get occurredAt(): Date {
    return this.props.occurredAt;
  }
  get producer(): string {
    return this.props.producer;
  }
  get version(): number {
    return this.props.version;
  }
  get actorUserId(): string | null {
    return this.props.actorUserId;
  }
  get actorIp(): string | null {
    return this.props.actorIp;
  }
  get payload(): Record<string, unknown> {
    return this.props.payload;
  }
  get traceId(): string | null {
    return this.props.traceId;
  }
  get recordedAt(): Date {
    return this.props.recordedAt;
  }

  /** Rehydrate a record from persistence without re-validating the envelope. */
  static rehydrate(props: AuditRecordProps): AuditRecord {
    return new AuditRecord(props);
  }

  /**
   * Normalize a raw domain-event envelope into an audit record.
   * `recordedAt` is the ingestion timestamp (set by the service clock), kept
   * separate from `occurredAt` (when the fact happened at the producer).
   */
  static fromEnvelope(
    raw: unknown,
    recordedAt: Date,
    options: FromEnvelopeOptions = {},
  ): AuditRecord {
    if (typeof raw !== 'object' || raw === null) {
      throw new MalformedEventError('envelope is not an object');
    }
    const env = raw as Record<string, unknown>;

    const eventId = requireString(env.eventId, 'eventId');
    const eventType = requireString(env.eventType, 'eventType');
    const producer = requireString(env.producer, 'producer');
    const occurredAt = parseDate(env.occurredAt);
    const version = normalizeVersion(env.version);
    const actor = normalizeActor(env.actor);
    // Redact known-sensitive keys and cap nesting depth before persisting
    // (defense-in-depth; doc 5.6).
    const payload = sanitizePayload(
      normalizePayload(env.payload),
      options.maxPayloadDepth ?? DEFAULT_MAX_PAYLOAD_DEPTH,
    );
    const traceId = optionalString(env.traceId);

    return new AuditRecord({
      eventId,
      eventType,
      occurredAt,
      producer,
      version,
      actorUserId: actor.userId,
      actorIp: actor.ip,
      payload,
      traceId,
      recordedAt,
    });
  }

  toPrimitives(): AuditRecordProps {
    return { ...this.props, payload: { ...this.props.payload } };
  }
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new MalformedEventError(`"${field}" is required`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function parseDate(value: unknown): Date {
  if (typeof value !== 'string' || value.length === 0) {
    throw new MalformedEventError('"occurredAt" is required');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new MalformedEventError('"occurredAt" is not a valid ISO-8601 date');
  }
  return date;
}

function normalizeVersion(value: unknown): number {
  if (value === undefined || value === null) {
    return 1;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new MalformedEventError('"version" must be a positive integer');
  }
  return value;
}

function normalizeActor(value: unknown): { userId: string | null; ip: string | null } {
  if (value === undefined || value === null) {
    return { userId: null, ip: null };
  }
  if (typeof value !== 'object') {
    throw new MalformedEventError('"actor" must be an object');
  }
  const actor = value as Record<string, unknown>;
  return {
    userId: optionalString(actor.userId),
    ip: optionalString(actor.ip),
  };
}

function normalizePayload(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) {
    return {};
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new MalformedEventError('"payload" must be an object');
  }
  return value as Record<string, unknown>;
}
