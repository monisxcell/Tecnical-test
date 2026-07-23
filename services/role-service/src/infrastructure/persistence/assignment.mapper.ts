import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { UserRoleAssignmentOrmEntity } from './user-role-assignment.orm-entity';

/**
 * Translates between the persistence model and the UserRoleAssignment entity.
 */
export class AssignmentMapper {
  static toDomain(row: UserRoleAssignmentOrmEntity): UserRoleAssignment {
    return UserRoleAssignment.rehydrate({
      id: row.id,
      userId: UserId.create(row.userId),
      roleId: row.roleId,
      assignedAt: row.assignedAt,
    });
  }

  static toOrm(
    assignment: UserRoleAssignment,
  ): UserRoleAssignmentOrmEntity {
    const row = new UserRoleAssignmentOrmEntity();
    row.id = assignment.id;
    row.userId = assignment.userId.toString();
    row.roleId = assignment.roleId;
    row.assignedAt = assignment.assignedAt;
    return row;
  }
}
