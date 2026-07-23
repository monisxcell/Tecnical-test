import { AuditRecord } from '../../../domain/entities/audit-record.entity';
import {
  AuditPage,
  AuditPageQuery,
  AuditRepository,
  SaveResult,
} from '../../ports/audit-repository.port';
import { LoggerPort } from '../../ports/logger.port';
import { Clock } from '../../ports/support.port';

/**
 * In-memory audit repository with idempotency by eventId, plus knobs to simulate
 * transient failures for retry/DLQ tests.
 */
export class InMemoryAuditRepository implements AuditRepository {
  private readonly byEventId = new Map<string, AuditRecord>();
  /** When set, save() throws this error to simulate a transient DB failure. */
  public failNextSaves = 0;
  public saveCalls = 0;

  async save(record: AuditRecord): Promise<SaveResult> {
    this.saveCalls += 1;
    if (this.failNextSaves > 0) {
      this.failNextSaves -= 1;
      throw new Error('mongo unavailable');
    }
    if (this.byEventId.has(record.eventId)) {
      return { deduplicated: true };
    }
    this.byEventId.set(record.eventId, record);
    return { deduplicated: false };
  }

  async findByEventId(eventId: string): Promise<AuditRecord | null> {
    return this.byEventId.get(eventId) ?? null;
  }

  async list(query: AuditPageQuery): Promise<AuditPage> {
    let all = Array.from(this.byEventId.values()).sort(
      (a, b) => b.recordedAt.getTime() - a.recordedAt.getTime(),
    );
    const { filter } = query;
    if (filter.eventType) all = all.filter((r) => r.eventType === filter.eventType);
    if (filter.producer) all = all.filter((r) => r.producer === filter.producer);
    if (filter.actorUserId)
      all = all.filter((r) => r.actorUserId === filter.actorUserId);
    if (filter.from) all = all.filter((r) => r.occurredAt >= filter.from!);
    if (filter.to) all = all.filter((r) => r.occurredAt <= filter.to!);
    const items = all.slice(query.offset, query.offset + query.limit);
    return { items, total: all.length };
  }

  seed(record: AuditRecord): void {
    this.byEventId.set(record.eventId, record);
  }

  get size(): number {
    return this.byEventId.size;
  }
}

export class FakeLogger implements LoggerPort {
  public readonly infos: Array<{ message: string; context?: object }> = [];
  public readonly warns: Array<{ message: string; context?: object }> = [];
  public readonly errors: Array<{ message: string; context?: object }> = [];
  info(message: string, context?: Record<string, unknown>): void {
    this.infos.push({ message, context });
  }
  warn(message: string, context?: Record<string, unknown>): void {
    this.warns.push({ message, context });
  }
  error(message: string, context?: Record<string, unknown>): void {
    this.errors.push({ message, context });
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
}

export function envelope(overrides: Record<string, unknown> = {}) {
  return {
    eventId: 'evt-1',
    eventType: 'user.registered',
    occurredAt: '2026-07-21T10:15:30.000Z',
    producer: 'user-service',
    version: 1,
    actor: { userId: 'user-9', ip: '203.0.113.10' },
    payload: { userId: 'user-9' },
    traceId: 'trace-abc',
    ...overrides,
  };
}
