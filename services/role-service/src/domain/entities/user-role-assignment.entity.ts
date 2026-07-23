import { UserId } from '../value-objects/user-id.vo';

interface AssignmentProps {
  id: string;
  userId: UserId;
  roleId: string;
  assignedAt: Date;
}

/**
 * Association between a user and a role. Modeled as its own entity (rather than
 * a collection inside Role) because the relationship is many-to-many and is the
 * unit that `role.assigned` / `role.revoked` events refer to. The pair
 * (userId, roleId) is unique, enforced at the repository.
 */
export class UserRoleAssignment {
  private constructor(private readonly props: AssignmentProps) {}

  static create(params: {
    id: string;
    userId: UserId;
    roleId: string;
    now: Date;
  }): UserRoleAssignment {
    return new UserRoleAssignment({
      id: params.id,
      userId: params.userId,
      roleId: params.roleId,
      assignedAt: params.now,
    });
  }

  static rehydrate(props: AssignmentProps): UserRoleAssignment {
    return new UserRoleAssignment({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): UserId {
    return this.props.userId;
  }

  get roleId(): string {
    return this.props.roleId;
  }

  get assignedAt(): Date {
    return this.props.assignedAt;
  }
}
