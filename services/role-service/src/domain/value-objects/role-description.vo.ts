import { InvalidRoleDescriptionError } from '../errors/domain-error';

/**
 * Optional human-readable description of a role. Immutable and self-validating:
 * trims whitespace, bounds the length and rejects control characters so a
 * description cannot smuggle escape sequences into logs or downstream views.
 */
export class RoleDescription {
  static readonly MAX_LENGTH = 500;
  // C0 and C1 control ranges, built from escapes so no literal control
  // characters appear in the source.
  private static readonly CONTROL_CHARS = new RegExp(
    '[\\u0000-\\u001F\\u007F-\\u009F]',
  );

  private constructor(private readonly value: string) {}

  static create(raw?: string | null): RoleDescription {
    if (raw === undefined || raw === null) {
      return new RoleDescription('');
    }
    if (typeof raw !== 'string') {
      throw new InvalidRoleDescriptionError('must be a string');
    }
    const normalized = raw.trim();
    if (normalized.length > RoleDescription.MAX_LENGTH) {
      throw new InvalidRoleDescriptionError(
        `must be at most ${RoleDescription.MAX_LENGTH} characters`,
      );
    }
    if (RoleDescription.CONTROL_CHARS.test(normalized)) {
      throw new InvalidRoleDescriptionError(
        'must not contain control characters',
      );
    }
    return new RoleDescription(normalized);
  }

  toString(): string {
    return this.value;
  }

  isEmpty(): boolean {
    return this.value.length === 0;
  }

  equals(other: RoleDescription): boolean {
    return other instanceof RoleDescription && other.value === this.value;
  }
}
