import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { CredentialOrmEntity } from './credential.orm-entity';

/**
 * Translates between the persistence model and the domain aggregate, keeping
 * TypeORM decorators out of the domain layer.
 */
export class CredentialMapper {
  static toDomain(row: CredentialOrmEntity): Credential {
    return Credential.rehydrate({
      id: row.id,
      email: Email.create(row.email),
      passwordHash: row.passwordHash,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  static toOrm(credential: Credential): CredentialOrmEntity {
    const row = new CredentialOrmEntity();
    row.id = credential.id;
    row.email = credential.email.toString();
    row.passwordHash = credential.passwordHash;
    row.createdAt = credential.createdAt;
    row.updatedAt = credential.updatedAt;
    return row;
  }
}
