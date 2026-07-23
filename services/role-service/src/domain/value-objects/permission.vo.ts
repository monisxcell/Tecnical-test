import { InvalidPermissionError } from '../errors/domain-error';

/**
 * Catalog of permissions recognized by the Authorization context. Permissions
 * are coarse-grained capabilities (`<resource>:<action>`) that roles group
 * together. Keeping the catalog closed (an allow-list) means a role can never
 * be granted an unknown capability, and downstream services can reason about a
 * fixed, documented set.
 */
export const PermissionCatalog = {
  UserRead: 'user:read',
  UserWrite: 'user:write',
  UserDelete: 'user:delete',
  RoleRead: 'role:read',
  RoleWrite: 'role:write',
  RoleAssign: 'role:assign',
  AuditRead: 'audit:read',
} as const;

export type PermissionValue =
  (typeof PermissionCatalog)[keyof typeof PermissionCatalog];

const ALL_PERMISSIONS: ReadonlySet<string> = new Set(
  Object.values(PermissionCatalog),
);

/**
 * Permission value object. Immutable and self-validating: only values present
 * in {@link PermissionCatalog} can be constructed.
 */
export class Permission {
  private constructor(private readonly value: PermissionValue) {}

  static create(raw: string): Permission {
    if (typeof raw !== 'string') {
      throw new InvalidPermissionError(String(raw));
    }
    const normalized = raw.trim().toLowerCase();
    if (!ALL_PERMISSIONS.has(normalized)) {
      throw new InvalidPermissionError(raw);
    }
    return new Permission(normalized as PermissionValue);
  }

  /** Returns every permission in the catalog as value objects. */
  static all(): Permission[] {
    return Object.values(PermissionCatalog).map((p) => new Permission(p));
  }

  toString(): PermissionValue {
    return this.value;
  }

  equals(other: Permission): boolean {
    return other instanceof Permission && other.value === this.value;
  }
}
