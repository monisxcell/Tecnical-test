import { UserId } from '../value-objects/user-id.vo';
import { UserRoleAssignment } from './user-role-assignment.entity';

const UUID = 'ce29b1a0-0000-4000-8000-000000000001';
const NOW = new Date('2026-07-21T10:00:00Z');

describe('UserRoleAssignment', () => {
  it('creates an assignment with the provided fields', () => {
    const a = UserRoleAssignment.create({
      id: 'a-1',
      userId: UserId.create(UUID),
      roleId: 'r-1',
      now: NOW,
    });
    expect(a.id).toBe('a-1');
    expect(a.userId.toString()).toBe(UUID);
    expect(a.roleId).toBe('r-1');
    expect(a.assignedAt).toEqual(NOW);
  });

  it('rehydrates from persisted props', () => {
    const a = UserRoleAssignment.rehydrate({
      id: 'a-2',
      userId: UserId.create(UUID),
      roleId: 'r-2',
      assignedAt: NOW,
    });
    expect(a.id).toBe('a-2');
    expect(a.roleId).toBe('r-2');
  });
});
