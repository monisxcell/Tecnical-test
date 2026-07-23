import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { AssignmentMapper } from './assignment.mapper';
import { UserRoleAssignmentOrmEntity } from './user-role-assignment.orm-entity';

const UUID = 'ce29b1a0-0000-4000-8000-000000000001';
const NOW = new Date('2026-07-21T10:00:00Z');

describe('AssignmentMapper', () => {
  it('maps a domain assignment to an ORM row', () => {
    const assignment = UserRoleAssignment.create({
      id: 'a-1',
      userId: UserId.create(UUID),
      roleId: 'r-1',
      now: NOW,
    });
    const row = AssignmentMapper.toOrm(assignment);
    expect(row.id).toBe('a-1');
    expect(row.userId).toBe(UUID);
    expect(row.roleId).toBe('r-1');
    expect(row.assignedAt).toEqual(NOW);
  });

  it('maps an ORM row back to a domain assignment', () => {
    const row = new UserRoleAssignmentOrmEntity();
    row.id = 'a-2';
    row.userId = UUID;
    row.roleId = 'r-2';
    row.assignedAt = NOW;

    const assignment = AssignmentMapper.toDomain(row);
    expect(assignment.id).toBe('a-2');
    expect(assignment.userId.toString()).toBe(UUID);
    expect(assignment.roleId).toBe('r-2');
  });
});
