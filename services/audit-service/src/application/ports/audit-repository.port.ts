import { AuditRecord } from '../../domain/entities/audit-record.entity';

/** Result of an idempotent insert (architecture doc 5.4). */
export interface SaveResult {
  /** True when an event with the same `eventId` was already stored. */
  deduplicated: boolean;
}

/** Read-side filters for the audit query API (CQRS query side, doc 4.3). */
export interface AuditRecordFilter {
  eventType?: string;
  producer?: string;
  actorUserId?: string;
  from?: Date;
  to?: Date;
}

export interface AuditPageQuery {
  offset: number;
  limit: number;
  filter: AuditRecordFilter;
}

export interface AuditPage {
  items: AuditRecord[];
  total: number;
}

/**
 * Persistence port for the audit log. Implemented in infrastructure over
 * MongoDB (Mongoose). Write side is append-only and idempotent by `eventId`;
 * read side supports filtered pagination.
 */
export interface AuditRepository {
  /**
   * Persist a record. Must be idempotent: a duplicate `eventId` is not stored
   * twice and is reported via {@link SaveResult.deduplicated} instead of
   * throwing (relies on a unique index on `eventId`).
   */
  save(record: AuditRecord): Promise<SaveResult>;
  findByEventId(eventId: string): Promise<AuditRecord | null>;
  list(query: AuditPageQuery): Promise<AuditPage>;
}
