import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { AuditRecordDocument } from './audit-record.schema';

/** Maps between the domain entity and the MongoDB document shape. */
export function toDocument(record: AuditRecord): AuditRecordDocument {
  return {
    eventId: record.eventId,
    eventType: record.eventType,
    occurredAt: record.occurredAt,
    recordedAt: record.recordedAt,
    producer: record.producer,
    version: record.version,
    actorUserId: record.actorUserId,
    actorIp: record.actorIp,
    payload: record.payload,
    traceId: record.traceId,
  };
}

export function toDomain(doc: AuditRecordDocument): AuditRecord {
  return AuditRecord.rehydrate({
    eventId: doc.eventId,
    eventType: doc.eventType,
    occurredAt: new Date(doc.occurredAt),
    recordedAt: new Date(doc.recordedAt),
    producer: doc.producer,
    version: doc.version,
    actorUserId: doc.actorUserId ?? null,
    actorIp: doc.actorIp ?? null,
    payload: doc.payload ?? {},
    traceId: doc.traceId ?? null,
  });
}
