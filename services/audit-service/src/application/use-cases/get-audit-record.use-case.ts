import { AuditRecordNotFoundError } from '../../domain/errors/domain-error';
import { AuditRepository } from '../ports/audit-repository.port';
import {
  AuditRecordView,
  toAuditRecordView,
} from '../dto/audit-record.view';

/**
 * CQRS query side: fetches a single audit record by its event id. Raises
 * {@link AuditRecordNotFoundError} (mapped to 404) when absent.
 */
export class GetAuditRecordUseCase {
  constructor(private readonly repository: AuditRepository) {}

  async execute(eventId: string): Promise<AuditRecordView> {
    const record = await this.repository.findByEventId(eventId);
    if (!record) {
      throw new AuditRecordNotFoundError(eventId);
    }
    return toAuditRecordView(record);
  }
}
