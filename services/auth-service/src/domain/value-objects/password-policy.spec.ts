import { WeakPasswordError } from '../errors/domain-error';
import { PasswordPolicy } from './password-policy';

describe('PasswordPolicy', () => {
  it('accepts a strong enough password', () => {
    expect(() => PasswordPolicy.validate('abcd1234')).not.toThrow();
  });

  it('rejects short passwords', () => {
    expect(() => PasswordPolicy.validate('a1b2')).toThrow(WeakPasswordError);
  });

  it('rejects overly long passwords', () => {
    expect(() => PasswordPolicy.validate('a1'.repeat(100))).toThrow(
      WeakPasswordError,
    );
  });

  it('requires letters and numbers', () => {
    expect(() => PasswordPolicy.validate('onlyletters')).toThrow(
      WeakPasswordError,
    );
    expect(() => PasswordPolicy.validate('12345678')).toThrow(
      WeakPasswordError,
    );
  });

  it('rejects non-string input', () => {
    // @ts-expect-error testing runtime guard
    expect(() => PasswordPolicy.validate(1234)).toThrow(WeakPasswordError);
  });
});
