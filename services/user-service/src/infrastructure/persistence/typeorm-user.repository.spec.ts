import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { TypeOrmUserRepository } from './typeorm-user.repository';
import { UserOrmEntity } from './user.orm-entity';

function row(id: string, active = true): UserOrmEntity {
  const r = new UserOrmEntity();
  r.id = id;
  r.email = `${id}@b.com`;
  r.name = `User ${id}`;
  r.active = active;
  r.createdAt = new Date('2026-07-21T10:00:00Z');
  r.updatedAt = new Date('2026-07-21T10:00:00Z');
  return r;
}

describe('TypeOrmUserRepository', () => {
  const repo = {
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    save: jest.fn(),
  };
  const sut = new TypeOrmUserRepository(repo as never);

  afterEach(() => jest.clearAllMocks());

  it('findById returns a mapped aggregate or null', async () => {
    repo.findOne.mockResolvedValueOnce(row('u-1'));
    const found = await sut.findById('u-1');
    expect(found?.id).toBe('u-1');

    repo.findOne.mockResolvedValueOnce(null);
    expect(await sut.findById('missing')).toBeNull();
  });

  it('findByEmail queries by the normalized email string', async () => {
    repo.findOne.mockResolvedValueOnce(row('u-1'));
    await sut.findByEmail(Email.create('U-1@b.com'));
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { email: 'u-1@b.com' },
    });
  });

  it('list maps rows and passes pagination, without an active filter', async () => {
    repo.findAndCount.mockResolvedValueOnce([[row('u-1'), row('u-2')], 2]);
    const page = await sut.list({ offset: 0, limit: 10 });
    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(2);
    expect(repo.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, skip: 0, take: 10 }),
    );
  });

  it('list applies the active filter when provided', async () => {
    repo.findAndCount.mockResolvedValueOnce([[row('u-1', true)], 1]);
    await sut.list({ offset: 5, limit: 5, active: true });
    expect(repo.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true }, skip: 5, take: 5 }),
    );
  });

  it('save persists the mapped ORM entity', async () => {
    const user = User.register({
      id: 'u-9',
      email: Email.create('a@b.com'),
      name: UserName.create('Ada L'),
      now: new Date(),
    });
    await sut.save(user);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u-9', email: 'a@b.com' }),
    );
  });
});
