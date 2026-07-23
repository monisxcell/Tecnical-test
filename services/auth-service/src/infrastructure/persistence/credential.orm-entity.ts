import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * TypeORM persistence model for credentials. Lives in the `auth` schema to keep
 * a strict logical boundary from user/role tables that share the same physical
 * PostgreSQL instance (see architecture doc 4.1).
 */
@Entity({ name: 'credentials', schema: 'auth' })
export class CredentialOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index('uq_credentials_email', { unique: true })
  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ name: 'password_hash', type: 'text' })
  passwordHash!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
