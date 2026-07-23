import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * TypeORM persistence model for user-role assignments. Lives in the `role`
 * schema. The (user_id, role_id) pair is unique so a role cannot be assigned to
 * the same user twice; `user_id` is indexed for the authorization read path.
 */
@Entity({ name: 'user_role_assignments', schema: 'role' })
@Index('uq_assignment_user_role', ['userId', 'roleId'], { unique: true })
@Index('ix_assignment_user', ['userId'])
@Index('ix_assignment_role', ['roleId'])
export class UserRoleAssignmentOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: string;

  @Column({ name: 'assigned_at', type: 'timestamptz' })
  assignedAt!: Date;
}
