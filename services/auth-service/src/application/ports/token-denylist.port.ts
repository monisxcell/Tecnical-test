/**
 * Revocation list for JWT identifiers (jti). Entries expire automatically after
 * the token's own remaining lifetime, so the denylist never grows unbounded.
 */
export interface TokenDenylist {
  revoke(jti: string, ttlSeconds: number): Promise<void>;
  isRevoked(jti: string): Promise<boolean>;
}
