import { MalformedEventError } from '../../domain/errors/domain-error';
import { LoggerPort } from '../ports/logger.port';
import { IngestEventUseCase } from './ingest-event.use-case';

export enum ConsumeAction {
  Ack = 'ack',
  Retry = 'retry',
  DeadLetter = 'dead-letter',
}

export interface ConsumeDecision {
  action: ConsumeAction;
  /** Next retry attempt number (only for {@link ConsumeAction.Retry}). */
  retryCount?: number;
  reason?: string;
}

/**
 * Pure decision logic for a single consumed message. Keeps the ack / retry /
 * dead-letter policy out of the amqp adapter so it can be unit-tested with fakes
 * (architecture doc 5.4). The infrastructure consumer translates a decision into
 * broker operations (ack, republish-with-backoff, nack-to-DLX).
 *
 * Policy:
 *  - unparseable body or a malformed envelope -> dead-letter (permanent, poison);
 *  - successful ingest (including idempotent duplicates) -> ack;
 *  - transient persistence error, attempts left -> retry;
 *  - transient persistence error, attempts exhausted -> dead-letter.
 */
export class ConsumeMessageUseCase {
  constructor(
    private readonly ingest: IngestEventUseCase,
    private readonly logger: LoggerPort,
    private readonly maxRetries: number,
    private readonly maxMessageBytes: number = 65536,
  ) {}

  async handle(rawBody: string, retryCount: number): Promise<ConsumeDecision> {
    // Size guard (DoS): the HTTP body limit does not apply to the AMQP path, so
    // oversized messages are rejected to the DLQ before parsing/persisting.
    const byteLength = Buffer.byteLength(rawBody, 'utf8');
    if (byteLength > this.maxMessageBytes) {
      this.logger.error('Dropping oversized message to DLQ', {
        bytes: byteLength,
        maxBytes: this.maxMessageBytes,
      });
      return {
        action: ConsumeAction.DeadLetter,
        reason: `message exceeds ${this.maxMessageBytes} bytes`,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      this.logger.error('Dropping unparseable message to DLQ', {
        bytes: rawBody.length,
      });
      return { action: ConsumeAction.DeadLetter, reason: 'unparseable body' };
    }

    try {
      await this.ingest.execute(parsed);
      return { action: ConsumeAction.Ack };
    } catch (err) {
      if (err instanceof MalformedEventError) {
        this.logger.error('Dropping malformed event to DLQ', {
          reason: err.message,
        });
        return { action: ConsumeAction.DeadLetter, reason: err.message };
      }

      const message = (err as Error).message;
      if (retryCount >= this.maxRetries) {
        this.logger.error('Retries exhausted; routing message to DLQ', {
          retryCount,
          maxRetries: this.maxRetries,
          reason: message,
        });
        return {
          action: ConsumeAction.DeadLetter,
          reason: `retries exhausted: ${message}`,
        };
      }

      this.logger.warn('Transient failure; scheduling retry', {
        retryCount: retryCount + 1,
        maxRetries: this.maxRetries,
        reason: message,
      });
      return { action: ConsumeAction.Retry, retryCount: retryCount + 1 };
    }
  }
}
