import { Permission } from '../value-objects/permission.vo';
import { RoleDescription } from '../value-objects/role-description.vo';
import { RoleName } from '../value-objects/role-name.vo';

interface RoleProps {
  id: string;
  name: RoleName;
  description: RoleDescription;
  permissions: Permission[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Role aggregate root. Represents a named set of permissions within the
 * Authorization bounded context. Permissions are kept as a de-duplicated,
 * order-independent set; the name is unique (enforced at the repository) and
 * maps onto the `roles` claim auth-service embeds in issued tokens.
 */
export class Role {
  private constructor(private props: RoleProps) {}

  static create(params: {
    id: string;
    name: RoleName;
    description: RoleDescription;
    permissions: Permission[];
    now: Date;
  }): Role {
    return new Role({
      id: params.id,
      name: params.name,
      description: params.description,
      permissions: Role.dedupe(params.permissions),
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  static rehydrate(props: RoleProps): Role {
    return new Role({ ...props, permissions: Role.dedupe(props.permissions) });
  }

  get id(): string {
    return this.props.id;
  }

  get name(): RoleName {
    return this.props.name;
  }

  get description(): RoleDescription {
    return this.props.description;
  }

  get permissions(): Permission[] {
    return [...this.props.permissions];
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  hasPermission(permission: Permission): boolean {
    return this.props.permissions.some((p) => p.equals(permission));
  }

  /**
   * Applies a partial update to the mutable parts of a role (description and/or
   * the permission set). Returns the list of fields that actually changed so the
   * caller can decide whether to persist / emit an event.
   */
  update(
    changes: { description?: RoleDescription; permissions?: Permission[] },
    now: Date,
  ): string[] {
    const changed: string[] = [];

    if (
      changes.description &&
      !changes.description.equals(this.props.description)
    ) {
      this.props.description = changes.description;
      changed.push('description');
    }

    if (
      changes.permissions &&
      !Role.samePermissions(changes.permissions, this.props.permissions)
    ) {
      this.props.permissions = Role.dedupe(changes.permissions);
      changed.push('permissions');
    }

    if (changed.length > 0) {
      this.props.updatedAt = now;
    }
    return changed;
  }

  private static dedupe(permissions: Permission[]): Permission[] {
    const seen = new Set<string>();
    const result: Permission[] = [];
    for (const permission of permissions) {
      const key = permission.toString();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(permission);
      }
    }
    return result;
  }

  private static samePermissions(a: Permission[], b: Permission[]): boolean {
    const setA = new Set(Role.dedupe(a).map((p) => p.toString()));
    const setB = new Set(Role.dedupe(b).map((p) => p.toString()));
    if (setA.size !== setB.size) {
      return false;
    }
    for (const value of setA) {
      if (!setB.has(value)) {
        return false;
      }
    }
    return true;
  }
}
