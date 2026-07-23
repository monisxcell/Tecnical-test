import { UserAlreadyInactiveError } from '../errors/domain-error';
import { Email } from '../value-objects/email.vo';
import { UserName } from '../value-objects/user-name.vo';
import { User } from './user.entity';

function build(now = new Date('2026-07-21T10:00:00Z')): User {
  return User.register({
    id: 'u-1',
    email: Email.create('a@b.com'),
    name: UserName.create('Ada Lovelace'),
    now,
  });
}

describe('User', () => {
  it('registers as active with matching timestamps', () => {
    const now = new Date('2026-07-21T10:00:00Z');
    const user = build(now);
    expect(user.id).toBe('u-1');
    expect(user.active).toBe(true);
    expect(user.createdAt).toEqual(now);
    expect(user.updatedAt).toEqual(now);
  });

  it('rehydrates from stored props', () => {
    const user = User.rehydrate({
      id: 'u-2',
      email: Email.create('c@d.com'),
      name: UserName.create('Grace H'),
      active: false,
      createdAt: new Date('2020-01-01T00:00:00Z'),
      updatedAt: new Date('2021-01-01T00:00:00Z'),
    });
    expect(user.active).toBe(false);
    expect(user.name.toString()).toBe('Grace H');
  });

  it('updates the name and reports the changed field', () => {
    const user = build();
    const later = new Date('2026-07-22T00:00:00Z');
    const changed = user.updateProfile(
      { name: UserName.create('Ada L') },
      later,
    );
    expect(changed).toEqual(['name']);
    expect(user.name.toString()).toBe('Ada L');
    expect(user.updatedAt).toEqual(later);
  });

  it('updates the active flag and reports the changed field', () => {
    const user = build();
    const changed = user.updateProfile({ active: false }, new Date());
    expect(changed).toEqual(['active']);
    expect(user.active).toBe(false);
  });

  it('reports both fields when both change', () => {
    const user = build();
    const changed = user.updateProfile(
      { name: UserName.create('New Name'), active: false },
      new Date(),
    );
    expect(changed.sort()).toEqual(['active', 'name']);
  });

  it('is a no-op when nothing actually changes', () => {
    const user = build();
    const before = user.updatedAt;
    const changed = user.updateProfile(
      { name: UserName.create('Ada Lovelace'), active: true },
      new Date('2030-01-01T00:00:00Z'),
    );
    expect(changed).toEqual([]);
    expect(user.updatedAt).toEqual(before);
  });

  it('deactivates an active profile', () => {
    const user = build();
    const later = new Date('2026-07-23T00:00:00Z');
    user.deactivate(later);
    expect(user.active).toBe(false);
    expect(user.updatedAt).toEqual(later);
  });

  it('rejects deactivating an already-inactive profile', () => {
    const user = build();
    user.deactivate(new Date());
    expect(() => user.deactivate(new Date())).toThrow(
      UserAlreadyInactiveError,
    );
  });
});
