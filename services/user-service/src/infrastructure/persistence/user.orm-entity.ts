import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * TypeORM persistence model for user profiles. Lives in the `user` schema to
 * keep a strict logical boundary from the auth/role tables that share the same
 * physical PostgreSQL instance (see architecture doc 4.1). No cross-schema
 * joins are performed.
 */
@Entity({ name: 'users', schema: 'user' })
export class UserOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index('uq_users_email', { unique: true })
  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
