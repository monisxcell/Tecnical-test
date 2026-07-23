import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { PasswordPolicy } from '../../domain/value-objects/password-policy';
import { CredentialRepository } from '../ports/credential-repository.port';
import { LoggerPort } from '../ports/logger.port';
import { PasswordHasher } from '../ports/password-hasher.port';
import { Clock, IdGenerator } from '../ports/support.port';

export interface RegisterCommand {
  email: string;
  password: string;
}

export interface RegisterResult {
  status: 'accepted';
}

/**
 * Registers a new set of credentials. Enforces email format and password policy
 * as domain invariants; delegates hashing to the {@link PasswordHasher} port.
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

    return { status: 'accepted' };
  }
}
