import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { UserOrmEntity } from './user.orm-entity';

/**
 * Translates between the persistence model and the domain aggregate, keeping
 * TypeORM decorators out of the domain layer.
 */
export class UserMapper {
  static toDomain(row: UserOrmEntity): User {
    return User.rehydrate({
      id: row.id,
      email: Email.create(row.email),
      name: UserName.create(row.name),
      active: row.active,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  static toOrm(user: User): UserOrmEntity {
    const row = new UserOrmEntity();
    row.id = user.id;
    row.email = user.email.toString();
    row.name = user.name.toString();
    row.active = user.active;
    row.createdAt = user.createdAt;
    row.updatedAt = user.updatedAt;
    return row;
  }
}
