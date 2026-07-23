import { DomainError, EmailAlreadyInUseError } from '../../domain/errors/domain-error';
import { LoggerPort } from '../ports/logger.port';
import { CreateUserUseCase } from './create-user.use-case';

/** Routing key of the auth-service integration event this use case reacts to. */
export const CREDENTIAL_REGISTERED_EVENT = 'auth.credential.registered';

export enum ProvisionAction {
  /** Successfully provisioned (or already present): remove from the queue. */
  Ack = 'ack',
  /** Transient failure (e.g. database down): redeliver with backoff. */
  Retry = 'retry',
  /** Poison/unrecoverable message: route to the dead-letter queue. */
  DeadLetter = 'dead_letter',
}

export interface ProvisionDecision {
  action: ProvisionAction;
  reason?: string;
}

interface CredentialRegisteredEnvelope {
  eventType?: string;
  traceId?: string | null;
  payload?: { userId?: unknown; email?: unknown };
}

/**
 * Reacts to `auth.credential.registered` by provisioning the matching user
 * profile (Hueco 1: registration only creates credentials; the profile lives in
 * this bounded context). Delegates to {@link CreateUserUseCase} so the normal
 * `user.registered` event chain still fires.
 *
 * Idempotent by design (RabbitMQ delivers at-least-once): a profile that already
 * exists surfaces as {@link EmailAlreadyInUseError} and is acked without
 * duplicating. Malformed/poison messages are dead-lettered; unexpected
 * (transient) failures are retried. Framework-free: the AMQP wiring lives in the
 * infrastructure consumer.
 */
export class ProvisionUserUseCase {
  constructor(
    private readonly createUser: CreateUserUseCase,
    private readonly logger: LoggerPort,
  ) {}

  async handle(rawMessage: string): Promise<ProvisionDecision> {
    let envelope: CredentialRegisteredEnvelope;
    try {
      envelope = JSON.parse(rawMessage) as CredentialRegisteredEnvelope;
    } catch {
      return this.deadLetter('malformed JSON');
    }

    if (envelope.eventType !== CREDENTIAL_REGISTERED_EVENT) {
      // Not our event (defensive: the binding is specific). Drop it silently.
      return { action: ProvisionAction.Ack, reason: 'ignored event type' };
    }

    const userId = envelope.payload?.userId;
    const email = envelope.payload?.email;
    if (typeof userId !== 'string' || typeof email !== 'string') {
      return this.deadLetter('missing userId or email in payload');
    }

    try {
      await this.createUser.execute({
        id: userId,
        email,
        name: this.deriveName(email, userId),
        actorUserId: null,
        ip: null,
        traceId: envelope.traceId ?? null,
      });
      return { action: ProvisionAction.Ack };
    } catch (err) {
      if (err instanceof EmailAlreadyInUseError) {
        // Already provisioned (duplicate delivery or replay): idempotent ack.
        return { action: ProvisionAction.Ack, reason: 'already provisioned' };
      }
      if (err instanceof DomainError) {
        // Validation failure (bad email/name): can never succeed -> dead-letter.
        this.logger.warn('Dead-lettering unprovisionable credential event', {
          userId,
          error: err.message,
        });
        return this.deadLetter(err.message);
      }
      // Unexpected (infrastructure) failure: retry.
      this.logger.warn('Transient failure provisioning profile; will retry', {
        userId,
        error: (err as Error).message,
      });
      return { action: ProvisionAction.Retry, reason: (err as Error).message };
    }
  }

  /** Display name derived from the email local-part, with a safe fallback. */
  private deriveName(email: string, userId: string): string {
    const local = (email.split('@')[0] ?? '').trim();
    return local.length >= 2 ? local : `user-${userId.slice(0, 8)}`;
  }

  private deadLetter(reason: string): ProvisionDecision {
    return { action: ProvisionAction.DeadLetter, reason };
  }
}
