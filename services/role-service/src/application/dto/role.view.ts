import { Role } from '../../domain/entities/role.entity';

/**
 * Read model returned by role queries and cached in Redis. Contains no secrets.
 * Dates are serialized as ISO strings so the shape survives JSON
 * (de)serialization in the cache unchanged.
 */
export interface RoleView {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export function toRoleView(role: Role): RoleView {
  return {
    id: role.id,
    name: role.name.toString(),
    description: role.description.toString(),
    permissions: role.permissions.map((p) => p.toString()),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}
