import { InvalidEmailError } from '../errors/domain-error';
import { Email } from './email.vo';

describe('Email', () => {
  it('normalizes to lowercase and trims', () => {
    const email = Email.create('  John.Doe@Acme.COM ');
    expect(email.toString()).toBe('john.doe@acme.com');
  });

  it('considers two emails with same normalized value equal', () => {
    expect(Email.create('a@b.com').equals(Email.create('A@B.com'))).toBe(true);
  });

  it('masks the local part for safe logging', () => {
    expect(Email.create('john.doe@acme.com').masked()).toBe('j***@acme.com');
  });

  it.each([
    ['no-at-sign'],
    ['missing@domain'],
    ['@nolocal.com'],
    ['spaces in@mail.com'],
    [''],
  ])('rejects invalid email "%s"', (value) => {
    expect(() => Email.create(value)).toThrow(InvalidEmailError);
  });

  it('rejects non-string input', () => {
    // @ts-expect-error testing runtime guard
    expect(() => Email.create(null)).toThrow(InvalidEmailError);
  });

  it('rejects emails over 254 chars', () => {
    const long = `${'a'.repeat(250)}@b.com`;
    expect(() => Email.create(long)).toThrow(InvalidEmailError);
  });
});
