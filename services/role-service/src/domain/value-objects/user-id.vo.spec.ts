import { InvalidUserIdError } from '../errors/domain-error';
import { UserId } from './user-id.vo';

const UUID = 'ce29b1a0-0000-4000-8000-000000000001';

describe('UserId', () => {
  it('accepts a valid UUID and normalizes case', () => {
    expect(UserId.create(UUID.toUpperCase()).toString()).toBe(UUID);
  });

  it('rejects a malformed id', () => {
    expect(() => UserId.create('not-a-uuid')).toThrow(InvalidUserIdError);
  });

  it('rejects a non-string', () => {
    expect(() => UserId.create(undefined as unknown as string)).toThrow(
      InvalidUserIdError,
    );
  });

  it('compares by value', () => {
    expect(UserId.create(UUID).equals(UserId.create(UUID))).toBe(true);
    expect(UserId.create(UUID).equals({} as UserId)).toBe(false);
  });
});
