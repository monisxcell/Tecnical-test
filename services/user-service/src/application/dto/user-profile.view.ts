import { User } from '../../domain/entities/user.entity';

/**
 * Read model returned by queries and cached in Redis. Contains no secrets (the
 * User bounded context never holds credentials). Dates are serialized as ISO
 * strings so the shape survives JSON (de)serialization in the cache unchanged.
 */
export interface UserProfileView {
  id: string;
  email: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Maps a User aggregate to its read model. `maskEmail` masks the local part of
 * the address (via the Email value object) so collection responses do not leak
 * full addresses for harvesting; the detail/self views pass the full address.
 */
export function toUserProfileView(
  user: User,
  options: { maskEmail?: boolean } = {},
): UserProfileView {
  return {
    id: user.id,
    email: options.maskEmail ? user.email.masked() : user.email.toString(),
    name: user.name.toString(),
    active: user.active,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
