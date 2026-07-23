import { Schema } from 'mongoose';

/**
 * MongoDB representation of an audit record. Documents are append-only: the
 * service never updates or deletes them (architecture doc 4.1).
 *
 * `eventId` carries a UNIQUE index which is the backbone of idempotent
 * consumption (doc 5.4): a redelivered event (RabbitMQ at-least-once) hits the
 * unique constraint and is deduplicated instead of stored twice.
 */
export interface AuditRecordDocument {
  eventId: string;
  eventType: string;
  occurredAt: Date;
  recordedAt: Date;
  producer: string;
  version: number;
  actorUserId: string | null;
  actorIp: string | null;
  payload: Record<string, unknown>;
  traceId: string | null;
}

export const AUDIT_COLLECTION = 'audit_records';
export const AUDIT_MODEL = 'AuditRecord';

export const AuditRecordSchema = new Schema<AuditRecordDocument>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true, index: true },
    occurredAt: { type: Date, required: true },
    recordedAt: { type: Date, required: true, index: true },
    producer: { type: String, required: true, index: true },
    version: { type: Number, required: true },
    actorUserId: { type: String, default: null, index: true },
    actorIp: { type: String, default: null },
    payload: { type: Schema.Types.Mixed, default: {} },
    traceId: { type: String, default: null },
  },
  {
    collection: AUDIT_COLLECTION,
    versionKey: false,
    // Reject any attempt to mutate a stored document at the schema level.
    strict: 'throw',
  },
);
