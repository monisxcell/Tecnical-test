import { Credential } from '../../domain/entities/credential.entity';
import {
  buildAuthEvent,
  CredentialRegisteredPayload,
} from '../../domain/events/auth-events';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { Email } from '../../domain/value-objects/email.vo';
import { PasswordPolicy } from '../../domain/value-objects/password-policy';
import { CredentialRepository } from '../ports/credential-repository.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { PasswordHasher } from '../ports/password-hasher.port';
import { Clock, IdGenerator } from '../ports/support.port';

export interface RegisterCommand {
  email: string;
  password: string;
  ip: string | null;
  traceId: string | null;
}

export interface RegisterResult {
  status: 'accepted';
}

/**
 * Registers a new set of credentials. Enforces email format and password policy
 * as domain invariants; delegates hashing to the {@link PasswordHasher} port.
 *
 * On a genuine registration it publishes `auth.credential.registered` so
 * user-service can provision the matching profile out-of-band (event-driven,
 * decoupled). Publication is best-effort and off the critical path: a broker
 * failure never fails the registration.
 *
 * Anti user-enumeration: the response is uniform (`{ status: 'accepted' }`) and
 * the HTTP status does not differ for an already-registered email. A duplicate
 * is silently ignored (confirmation is deferred to an out-of-band flow), so an
 * attacker cannot probe which emails exist by diffing responses. A dummy hash
 * verification equalizes the timing of the duplicate path.
 */
export class RegisterUseCase {
  constructor(
    private readonly credentials: CredentialRepository,
    private readonly hasher: PasswordHasher,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: RegisterCommand): Promise<RegisterResult> {
    const email = Email.create(command.email);
    PasswordPolicy.validate(command.password);

    const existing = await this.credentials.findByEmail(email);
    if (existing) {
      await this.hasher.dummyVerify(command.password);
      this.logger.warn('Registration attempted for existing email', {
        email: email.masked(),
      });
      return { status: 'accepted' };
    }

    const passwordHash = await this.hasher.hash(command.password);
    const credential = Credential.register({
      id: this.ids.uuid(),
      email,
      passwordHash,
      now: this.clock.now(),
    });

    await this.credentials.save(credential);

    await this.emitRegistered(credential, command);

    return { status: 'accepted' };
  }

  private async emitRegistered(
    credential: Credential,
    command: RegisterCommand,
  ): Promise<void> {
    const event = buildAuthEvent<CredentialRegisteredPayload>({
      eventId: this.ids.uuid(),
      routingKey: AuthRoutingKeys.CredentialRegistered,
      occurredAt: this.clock.now(),
      actor: { userId: credential.id, ip: command.ip },
      payload: {
        // userId === credential id === JWT `sub`: the profile is aligned with
        // the credential subject across bounded contexts.
        userId: credential.id,
        email: credential.email.toString(),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(AuthRoutingKeys.CredentialRegistered, event);
    } catch (err) {
      // Provisioning is off the critical path: log and continue. The profile
      // can be re-provisioned later; registration itself has succeeded.
      this.logger.warn(
        `Failed to publish ${AuthRoutingKeys.CredentialRegistered}`,
        { error: (err as Error).message },
      );
    }
  }
}
