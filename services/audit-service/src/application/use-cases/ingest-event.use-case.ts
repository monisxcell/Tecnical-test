import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { AuditRepository } from '../ports/audit-repository.port';
import { LoggerPort } from '../ports/logger.port';
import { Clock } from '../ports/support.port';

export interface IngestResult {
  eventId: string;
  eventType: string;
  /** True when the event was newly persisted; false when it was a duplicate. */
  stored: boolean;
  deduplicated: boolean;
}

/**
 * CQRS command side (architecture doc 4.3): normalizes an incoming domain-event
 * envelope into an immutable audit document and persists it.
 *
 * Framework-free: the RabbitMQ consumer (infrastructure) parses the raw message
 * and delegates here. Failure semantics are explicit so the consumer can decide
 * ack / retry / dead-letter:
 *  - a malformed envelope raises {@link MalformedEventError} (permanent);
 *  - a duplicate `eventId` is deduplicated and reported, not thrown (at-least-once
 *    delivery tolerance, doc 5.4);
 *  - any other persistence error propagates so the consumer can retry.
 */
export class IngestEventUseCase {
  constructor(
    private readonly repository: AuditRepository,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
    private readonly maxPayloadDepth?: number,
  ) {}

  async execute(raw: unknown): Promise<IngestResult> {
    const record = AuditRecord.fromEnvelope(raw, this.clock.now(), {
      maxPayloadDepth: this.maxPayloadDepth,
    });

    const { deduplicated } = await this.repository.save(record);

    if (deduplicated) {
      this.logger.info('Duplicate event ignored (idempotent consume)', {
        eventId: record.eventId,
        eventType: record.eventType,
        traceId: record.traceId,
      });
    } else {
      this.logger.info('Audit record stored', {
        eventId: record.eventId,
        eventType: record.eventType,
        producer: record.producer,
        traceId: record.traceId,
      });
    }

    return {
      eventId: record.eventId,
      eventType: record.eventType,
      stored: !deduplicated,
      deduplicated,
    };
  }
}
