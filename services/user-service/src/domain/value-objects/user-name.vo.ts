import { InvalidUserNameError } from '../errors/domain-error';

/**
 * Display name value object. Immutable and self-validating: trims surrounding
 * whitespace, collapses inner runs of whitespace, enforces length bounds and
 * rejects control characters so a name cannot smuggle escape sequences into
 * logs or downstream views.
 */
export class UserName {
  static readonly MIN_LENGTH = 2;
  static readonly MAX_LENGTH = 120;
  // C0 and C1 control ranges, built from escapes so no literal
  // control characters appear in the source.
  private static readonly CONTROL_CHARS = new RegExp(
    '[\u0000-\u001F\u007F-\u009F]',
  );

  private constructor(private readonly value: string) {}

  static create(raw: string): UserName {
    if (typeof raw !== 'string') {
      throw new InvalidUserNameError('name must be a string');
    }
    const normalized = raw.trim().replace(/\s+/g, ' ');
    if (normalized.length < UserName.MIN_LENGTH) {
      throw new InvalidUserNameError(
        `must be at least ${UserName.MIN_LENGTH} characters`,
      );
    }
    if (normalized.length > UserName.MAX_LENGTH) {
      throw new InvalidUserNameError(
        `must be at most ${UserName.MAX_LENGTH} characters`,
      );
    }
    if (UserName.CONTROL_CHARS.test(normalized)) {
      throw new InvalidUserNameError('must not contain control characters');
    }
    return new UserName(normalized);
  }

  toString(): string {
    return this.value;
  }

  equals(other: UserName): boolean {
    return other instanceof UserName && other.value === this.value;
  }
}
