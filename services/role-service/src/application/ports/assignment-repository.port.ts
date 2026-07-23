import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { UserId } from '../../domain/value-objects/user-id.vo';

export interface AssignmentRepository {
  find(userId: UserId, roleId: string): Promise<UserRoleAssignment | null>;
  listByUser(userId: UserId): Promise<UserRoleAssignment[]>;
  countByRole(roleId: string): Promise<number>;
  save(assignment: UserRoleAssignment): Promise<void>;
  delete(id: string): Promise<void>;
}
