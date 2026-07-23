import { InvalidUserIdError } from '../errors/domain-error';

/**
 * Identifier of a user owned by the Identity/User contexts. The Authorization
 * context only references users by id (no cross-service joins), so it validates
 * the shape (UUID) without dereferencing the user. This keeps the bounded
 * context boundary intact (architecture doc 4.1).
 */
export class UserId {
  private static readonly UUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  private constructor(private readonly value: string) {}

  static create(raw: string): UserId {
    if (typeof raw !== 'string' || !UserId.UUID.test(raw.trim())) {
      throw new InvalidUserIdError('must be a valid UUID');
    }
    return new UserId(raw.trim().toLowerCase());
  }

  toString(): string {
    return this.value;
  }

  equals(other: UserId): boolean {
    return other instanceof UserId && other.value === this.value;
  }
}
