import { InvalidEmailError } from '../errors/domain-error';

/**
 * Email value object. Immutable, self-validating and normalized (lowercase,
 * trimmed). Guarantees that any Email in the domain is well-formed.
 */
export class Email {
  private static readonly PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  private constructor(private readonly value: string) {}

  static create(raw: string): Email {
    if (typeof raw !== 'string') {
      throw new InvalidEmailError(String(raw));
    }
    const normalized = raw.trim().toLowerCase();
    if (normalized.length === 0 || normalized.length > 254) {
      throw new InvalidEmailError(raw);
    }
    if (!Email.PATTERN.test(normalized)) {
      throw new InvalidEmailError(raw);
    }
    return new Email(normalized);
  }

  toString(): string {
    return this.value;
  }

  equals(other: Email): boolean {
    return other instanceof Email && other.value === this.value;
  }

  /**
   * Masks the local part for safe inclusion in events/logs.
   * e.g. "john.doe@acme.com" -> "j***@acme.com"
   */
  masked(): string {
    const [local, domain] = this.value.split('@');
    const head = local.charAt(0);
    return `${head}***@${domain}`;
  }
}
