import { Email } from '../value-objects/email.vo';

interface CredentialProps {
  id: string;
  email: Email;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Credential aggregate root. Represents a set of login credentials owned by a
 * subject (userId === id). Holds the password *hash* only; the plaintext never
 * enters the domain state. Hashing/verification are delegated to a port so the
 * algorithm (argon2/bcrypt) stays an infrastructure detail.
 */
export class Credential {
  private constructor(private props: CredentialProps) {}

  static register(params: {
    id: string;
    email: Email;
    passwordHash: string;
    now: Date;
  }): Credential {
    return new Credential({
      id: params.id,
      email: params.email,
      passwordHash: params.passwordHash,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  static rehydrate(props: CredentialProps): Credential {
    return new Credential({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get email(): Email {
    return this.props.email;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  changePassword(newHash: string, now: Date): void {
    this.props.passwordHash = newHash;
    this.props.updatedAt = now;
  }
}
