import { Role } from '../../domain/entities/role.entity';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { RoleOrmEntity } from './role.orm-entity';

/**
 * Translates between the persistence model and the Role aggregate, keeping
 * TypeORM decorators out of the domain layer.
 */
export class RoleMapper {
  static toDomain(row: RoleOrmEntity): Role {
    return Role.rehydrate({
      id: row.id,
      name: RoleName.create(row.name),
      description: RoleDescription.create(row.description),
      permissions: (row.permissions ?? [])
        .filter((p) => p.length > 0)
        .map((p) => Permission.create(p)),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  static toOrm(role: Role): RoleOrmEntity {
    const row = new RoleOrmEntity();
    row.id = role.id;
    row.name = role.name.toString();
    row.description = role.description.toString();
    row.permissions = role.permissions.map((p) => p.toString());
    row.createdAt = role.createdAt;
    row.updatedAt = role.updatedAt;
    return row;
  }
}
