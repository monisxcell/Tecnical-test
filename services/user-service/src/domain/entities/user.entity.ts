import { UserAlreadyInactiveError } from '../errors/domain-error';
import { Email } from '../value-objects/email.vo';
import { UserName } from '../value-objects/user-name.vo';

interface UserProps {
  id: string;
  email: Email;
  name: UserName;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * User aggregate root. Represents a user profile within the User bounded
 * context: identity (id/email), a display name and an active/inactive lifecycle
 * state. Credentials (password) are owned by auth-service and never live here
 * (see architecture doc 4.1); this aggregate holds no secrets.
 */
export class User {
  private constructor(private props: UserProps) {}

  static register(params: {
    id: string;
    email: Email;
    name: UserName;
    now: Date;
  }): User {
    return new User({
      id: params.id,
      email: params.email,
      name: params.name,
      active: true,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  static rehydrate(props: UserProps): User {
    return new User({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get email(): Email {
    return this.props.email;
  }

  get name(): UserName {
    return this.props.name;
  }

  get active(): boolean {
    return this.props.active;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  /**
   * Applies a partial profile update. Returns the set of fields that actually
   * changed so the caller can decide whether to persist / emit an event.
   */
  updateProfile(
    changes: { name?: UserName; active?: boolean },
    now: Date,
  ): string[] {
    const changed: string[] = [];
    if (changes.name && !changes.name.equals(this.props.name)) {
      this.props.name = changes.name;
      changed.push('name');
    }
    if (
      typeof changes.active === 'boolean' &&
      changes.active !== this.props.active
    ) {
      this.props.active = changes.active;
      changed.push('active');
    }
    if (changed.length > 0) {
      this.props.updatedAt = now;
    }
    return changed;
  }

  /** Soft-delete: marks the profile inactive. Idempotency is a domain rule. */
  deactivate(now: Date): void {
    if (!this.props.active) {
      throw new UserAlreadyInactiveError();
    }
    this.props.active = false;
    this.props.updatedAt = now;
  }
}
