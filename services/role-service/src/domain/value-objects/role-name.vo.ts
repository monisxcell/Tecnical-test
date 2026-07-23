import { InvalidRoleNameError } from '../errors/domain-error';

/**
 * Role name value object. Immutable, self-validating and normalized to a stable
 * canonical form (lowercase, trimmed). A role name is an identifier-like slug:
 * letters, digits, `-` and `_`, so it maps cleanly onto the `roles` claim that
 * auth-service embeds in the JWT. Uniqueness is enforced at the repository.
 */
export class RoleName {
  static readonly MIN_LENGTH = 2;
  static readonly MAX_LENGTH = 64;
  private static readonly PATTERN = /^[a-z0-9]([a-z0-9_-]*[a-z0-9])?$/;

  private constructor(private readonly value: string) {}

  static create(raw: string): RoleName {
    if (typeof raw !== 'string') {
      throw new InvalidRoleNameError('name must be a string');
    }
    const normalized = raw.trim().toLowerCase();
    if (normalized.length < RoleName.MIN_LENGTH) {
      throw new InvalidRoleNameError(
        `must be at least ${RoleName.MIN_LENGTH} characters`,
      );
    }
    if (normalized.length > RoleName.MAX_LENGTH) {
      throw new InvalidRoleNameError(
        `must be at most ${RoleName.MAX_LENGTH} characters`,
      );
    }
    if (!RoleName.PATTERN.test(normalized)) {
      throw new InvalidRoleNameError(
        'must contain only letters, digits, hyphen or underscore',
      );
    }
    return new RoleName(normalized);
  }

  toString(): string {
    return this.value;
  }

  equals(other: RoleName): boolean {
    return other instanceof RoleName && other.value === this.value;
  }
}
