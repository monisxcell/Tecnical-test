import { WeakPasswordError } from '../errors/domain-error';

/**
 * Encapsulates the plaintext password policy. Lives in the domain because the
 * strength rules are a business invariant, independent of how the hash is
 * eventually computed (that is an infrastructure concern behind a port).
 */
export class PasswordPolicy {
  static readonly MIN_LENGTH = 8;
  static readonly MAX_LENGTH = 128;

  static validate(raw: string): void {
    if (typeof raw !== 'string') {
      throw new WeakPasswordError('password must be a string');
    }
    if (raw.length < PasswordPolicy.MIN_LENGTH) {
      throw new WeakPasswordError(
        `minimum length is ${PasswordPolicy.MIN_LENGTH} characters`,
      );
    }
    if (raw.length > PasswordPolicy.MAX_LENGTH) {
      throw new WeakPasswordError(
        `maximum length is ${PasswordPolicy.MAX_LENGTH} characters`,
      );
    }
    const hasLetter = /[A-Za-z]/.test(raw);
    const hasNumber = /[0-9]/.test(raw);
    if (!hasLetter || !hasNumber) {
      throw new WeakPasswordError('must contain letters and numbers');
    }
  }
}
