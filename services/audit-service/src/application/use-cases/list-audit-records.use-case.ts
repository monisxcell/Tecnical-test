import {
  AuditPage,
  AuditRecordFilter,
  AuditRepository,
} from '../ports/audit-repository.port';
import {
  AuditRecordView,
  toAuditRecordView,
} from '../dto/audit-record.view';

export interface ListAuditQuery {
  page?: number;
  pageSize?: number;
  eventType?: string;
  producer?: string;
  actorUserId?: string;
  from?: Date;
  to?: Date;
}

export interface PagedAuditRecords {
  items: AuditRecordView[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * CQRS query side (architecture doc 4.3): reads the audit history with
 * defensive pagination bounds and optional filters (event type, producer,
 * actor, date range). Purely a read model; never mutates state.
 */
export class ListAuditRecordsUseCase {
  static readonly DEFAULT_PAGE_SIZE = 20;
  static readonly MAX_PAGE_SIZE = 100;

  constructor(private readonly repository: AuditRepository) {}

  async execute(query: ListAuditQuery): Promise<PagedAuditRecords> {
    const page = this.normalizePage(query.page);
    const pageSize = this.normalizePageSize(query.pageSize);

    const filter = this.buildFilter(query);

    const result: AuditPage = await this.repository.list({
      offset: (page - 1) * pageSize,
      limit: pageSize,
      filter,
    });

    return {
      items: result.items.map(toAuditRecordView),
      total: result.total,
      page,
      pageSize,
    };
  }

  private buildFilter(query: ListAuditQuery): AuditRecordFilter {
    const filter: AuditRecordFilter = {};
    const eventType = trimOrUndefined(query.eventType);
    const producer = trimOrUndefined(query.producer);
    const actorUserId = trimOrUndefined(query.actorUserId);
    if (eventType) filter.eventType = eventType;
    if (producer) filter.producer = producer;
    if (actorUserId) filter.actorUserId = actorUserId;
    if (query.from && !Number.isNaN(query.from.getTime())) {
      filter.from = query.from;
    }
    if (query.to && !Number.isNaN(query.to.getTime())) {
      filter.to = query.to;
    }
    return filter;
  }

  private normalizePage(raw?: number): number {
    if (!raw || !Number.isFinite(raw) || raw < 1) {
      return 1;
    }
    return Math.floor(raw);
  }

  private normalizePageSize(raw?: number): number {
    if (!raw || !Number.isFinite(raw) || raw < 1) {
      return ListAuditRecordsUseCase.DEFAULT_PAGE_SIZE;
    }
    return Math.min(Math.floor(raw), ListAuditRecordsUseCase.MAX_PAGE_SIZE);
  }
}

function trimOrUndefined(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
