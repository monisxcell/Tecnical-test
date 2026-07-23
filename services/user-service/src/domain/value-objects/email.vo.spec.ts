import { InvalidEmailError } from '../errors/domain-error';
import { Email } from './email.vo';

describe('Email', () => {
  it('normalizes to lowercase and trims', () => {
    const email = Email.create('  User@Acme.COM ');
    expect(email.toString()).toBe('user@acme.com');
  });

  it('rejects malformed addresses', () => {
    for (const bad of ['', 'no-at', 'a@b', 'a b@c.com', 'x@y.']) {
      expect(() => Email.create(bad)).toThrow(InvalidEmailError);
    }
  });

  it('rejects a non-string value', () => {
    expect(() => Email.create(null as unknown as string)).toThrow(
      InvalidEmailError,
    );
  });

  it('rejects an over-long address', () => {
    const long = `${'a'.repeat(250)}@b.com`;
    expect(() => Email.create(long)).toThrow(InvalidEmailError);
  });

  it('compares by value', () => {
    expect(Email.create('a@b.com').equals(Email.create('A@B.com'))).toBe(true);
    expect(Email.create('a@b.com').equals(Email.create('c@b.com'))).toBe(false);
    expect(Email.create('a@b.com').equals('a@b.com' as never)).toBe(false);
  });

  it('masks the local part', () => {
    expect(Email.create('john.doe@acme.com').masked()).toBe('j***@acme.com');
  });
});
