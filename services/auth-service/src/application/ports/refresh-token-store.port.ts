/**
 * Tracks the currently valid refresh-token identifier per issuance so refresh
 * tokens can be rotated and individually revoked (logout, compromise).
 */
export interface RefreshTokenStore {
  save(jti: string, userId: string, ttlSeconds: number): Promise<void>;

  /**
   * Atomically claims and removes a refresh jti. Returns the owning userId if
   * the token was still valid, or null if it was already consumed/absent. The
   * atomicity guarantees that concurrent refreshes cannot both succeed (no
   * double rotation / token reuse race).
   */
  consume(jti: string): Promise<string | null>;

  /** Revokes a single refresh jti (used on logout). */
  revoke(jti: string): Promise<void>;

  /**
   * Revokes every refresh token currently issued to a subject. Invoked on
   * detected refresh-token reuse to invalidate the whole token family.
   */
  revokeAllForUser(userId: string): Promise<void>;
}
