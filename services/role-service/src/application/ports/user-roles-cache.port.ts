import { RoleView } from '../dto/role.view';

/**
 * Cache-aside port for the set of roles assigned to a user (architecture doc
 * 5.5). This is the hot read path for authorization decisions. Reads populate
 * the cache; assign/revoke invalidate it (directed invalidation on
 * `role.assigned`/`role.revoked`). Implementations must be best-effort: a cache
 * failure must never break a read/write of the source of truth (PostgreSQL).
 */
export interface UserRolesCache {
  get(userId: string): Promise<RoleView[] | null>;
  set(userId: string, roles: RoleView[]): Promise<void>;
  invalidate(userId: string): Promise<void>;
}
