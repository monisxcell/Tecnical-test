import { UserProfileView } from '../dto/user-profile.view';

/**
 * Cache-aside port for user profiles (architecture doc 5.5). Reads populate the
 * cache; mutations invalidate it. Implementations must be best-effort: a cache
 * failure must never break a read/write of the source of truth (PostgreSQL).
 */
export interface UserCache {
  get(id: string): Promise<UserProfileView | null>;
  set(view: UserProfileView): Promise<void>;
  invalidate(id: string): Promise<void>;
}
