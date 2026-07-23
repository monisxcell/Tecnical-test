import { In } from 'typeorm';
import { Role } from '../../domain/entities/role.entity';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { TypeOrmRoleRepository } from './typeorm-role.repository';
import { RoleOrmEntity } from './role.orm-entity';

function row(id: string, name: string): RoleOrmEntity {
  const r = new RoleOrmEntity();
  r.id = id;
  r.name = name;
  r.description = '';
  r.permissions = ['user:read'];
  r.createdAt = new Date('2026-07-21T10:00:00Z');
  r.updatedAt = new Date('2026-07-21T10:00:00Z');
  return r;
}

describe('TypeOrmRoleRepository', () => {
  const repo = {
    findOne: jest.fn(),
    find: jest.fn(),
    findAndCount: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const sut = new TypeOrmRoleRepository(repo as never);

  afterEach(() => jest.clearAllMocks());

  it('findById returns a mapped aggregate or null', async () => {
    repo.findOne.mockResolvedValueOnce(row('r-1', 'editor'));
    expect((await sut.findById('r-1'))?.id).toBe('r-1');
    repo.findOne.mockResolvedValueOnce(null);
    expect(await sut.findById('missing')).toBeNull();
  });

  it('findByName queries by the normalized name string', async () => {
    repo.findOne.mockResolvedValueOnce(row('r-1', 'editor'));
    await sut.findByName(RoleName.create('EDITOR'));
    expect(repo.findOne).toHaveBeenCalledWith({ where: { name: 'editor' } });
  });

  it('findByIds returns [] for an empty id list without querying', async () => {
    expect(await sut.findByIds([])).toEqual([]);
    expect(repo.find).not.toHaveBeenCalled();
  });

  it('findByIds queries with an IN clause', async () => {
    repo.find.mockResolvedValueOnce([row('r-1', 'editor'), row('r-2', 'viewer')]);
    const result = await sut.findByIds(['r-1', 'r-2']);
    expect(result).toHaveLength(2);
    expect(repo.find).toHaveBeenCalledWith({ where: { id: In(['r-1', 'r-2']) } });
  });

  it('list maps rows and passes pagination', async () => {
    repo.findAndCount.mockResolvedValueOnce([[row('r-1', 'editor')], 1]);
    const page = await sut.list({ offset: 0, limit: 10 });
    expect(page.total).toBe(1);
    expect(page.items).toHaveLength(1);
    expect(repo.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10 }),
    );
  });

  it('save persists the mapped ORM entity', async () => {
    const role = Role.create({
      id: 'r-9',
      name: RoleName.create('editor'),
      description: RoleDescription.create(''),
      permissions: [Permission.create('user:read')],
      now: new Date(),
    });
    await sut.save(role);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r-9', name: 'editor' }),
    );
  });

  it('delete removes by id', async () => {
    await sut.delete('r-1');
    expect(repo.delete).toHaveBeenCalledWith({ id: 'r-1' });
  });
});
