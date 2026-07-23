export interface VerifiedToken {
  subject: string;
  email: string;
  roles: string[];
  jti: string;
  expiresAt: Date;
}

/**
 * Verifies access tokens issued by auth-service. Distributed validation: each
 * service checks the signature and claims locally without calling auth per
 * request (architecture doc 5.1). Development uses HS256 with the shared
 * `JWT_SECRET`; the port is algorithm-agnostic so it can be swapped for an
 * RS256/JWKS implementation without touching the guard or use cases.
 */
export interface TokenVerifier {
  verify(token: string): VerifiedToken;
  /** Reported for observability / JWKS metadata. */
  algorithm(): string;
}
