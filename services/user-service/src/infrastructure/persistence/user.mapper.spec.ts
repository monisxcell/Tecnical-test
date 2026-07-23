import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { UserMapper } from './user.mapper';
import { UserOrmEntity } from './user.orm-entity';

describe('UserMapper', () => {
  const now = new Date('2026-07-21T10:00:00Z');

  it('maps a domain aggregate to an ORM row', () => {
    const user = User.register({
      id: 'u-1',
      email: Email.create('a@b.com'),
      name: UserName.create('Ada L'),
      now,
    });
    const row = UserMapper.toOrm(user);
    expect(row.id).toBe('u-1');
    expect(row.email).toBe('a@b.com');
    expect(row.name).toBe('Ada L');
    expect(row.active).toBe(true);
  });

  it('rehydrates a domain aggregate from an ORM row', () => {
    const row = new UserOrmEntity();
    row.id = 'u-2';
    row.email = 'c@d.com';
    row.name = 'Grace H';
    row.active = false;
    row.createdAt = now;
    row.updatedAt = now;

    const user = UserMapper.toDomain(row);
    expect(user.id).toBe('u-2');
    expect(user.email.toString()).toBe('c@d.com');
    expect(user.name.toString()).toBe('Grace H');
    expect(user.active).toBe(false);
  });

  it('round-trips without loss', () => {
    const user = User.register({
      id: 'u-3',
      email: Email.create('r@t.com'),
      name: UserName.create('Round Trip'),
      now,
    });
    const back = UserMapper.toDomain(UserMapper.toOrm(user));
    expect(back.email.equals(user.email)).toBe(true);
    expect(back.name.equals(user.name)).toBe(true);
  });
});
