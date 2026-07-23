import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { TypeOrmAssignmentRepository } from './typeorm-assignment.repository';
import { UserRoleAssignmentOrmEntity } from './user-role-assignment.orm-entity';

const UUID = 'ce29b1a0-0000-4000-8000-000000000001';

function row(id: string, roleId: string): UserRoleAssignmentOrmEntity {
  const r = new UserRoleAssignmentOrmEntity();
  r.id = id;
  r.userId = UUID;
  r.roleId = roleId;
  r.assignedAt = new Date('2026-07-21T10:00:00Z');
  return r;
}

describe('TypeOrmAssignmentRepository', () => {
  const repo = {
    findOne: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const sut = new TypeOrmAssignmentRepository(repo as never);

  afterEach(() => jest.clearAllMocks());

  it('find queries by user id and role id', async () => {
    repo.findOne.mockResolvedValueOnce(row('a-1', 'r-1'));
    const found = await sut.find(UserId.create(UUID), 'r-1');
    expect(found?.id).toBe('a-1');
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { userId: UUID, roleId: 'r-1' },
    });
  });

  it('find returns null on a miss', async () => {
    repo.findOne.mockResolvedValueOnce(null);
    expect(await sut.find(UserId.create(UUID), 'r-x')).toBeNull();
  });

  it('listByUser maps rows', async () => {
    repo.find.mockResolvedValueOnce([row('a-1', 'r-1'), row('a-2', 'r-2')]);
    const result = await sut.listByUser(UserId.create(UUID));
    expect(result.map((a) => a.roleId)).toEqual(['r-1', 'r-2']);
  });

  it('countByRole delegates to count', async () => {
    repo.count.mockResolvedValueOnce(3);
    expect(await sut.countByRole('r-1')).toBe(3);
    expect(repo.count).toHaveBeenCalledWith({ where: { roleId: 'r-1' } });
  });

  it('save persists the mapped ORM entity', async () => {
    const assignment = UserRoleAssignment.create({
      id: 'a-9',
      userId: UserId.create(UUID),
      roleId: 'r-1',
      now: new Date(),
    });
    await sut.save(assignment);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a-9', roleId: 'r-1' }),
    );
  });

  it('delete removes by id', async () => {
    await sut.delete('a-1');
    expect(repo.delete).toHaveBeenCalledWith({ id: 'a-1' });
  });
});
