import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * TypeORM persistence model for roles. Lives in the `role` schema to keep a
 * strict logical boundary from the auth/user tables that share the same
 * physical PostgreSQL instance (see architecture doc 4.1). No cross-schema
 * joins are performed. Permissions are stored as a simple string array.
 */
@Entity({ name: 'roles', schema: 'role' })
export class RoleOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index('uq_roles_name', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  name!: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  description!: string;

  @Column({ type: 'simple-array', default: '' })
  permissions!: string[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
