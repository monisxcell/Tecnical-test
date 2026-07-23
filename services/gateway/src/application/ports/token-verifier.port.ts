export interface VerifiedToken {
  subject: string;
  email: string;
  roles: string[];
  jti: string;
  expiresAt: Date;
}

/**
 * Verifies access tokens issued by auth-service. The gateway performs a coarse
 * edge check (authenticated?) locally, without calling auth per request
 * (architecture doc 5.1 and 5.2). Fine-grained authorization stays in each
 * downstream service. Development uses HS256 with the shared `JWT_SECRET`; the
 * port is algorithm-agnostic so it can be swapped for an RS256/JWKS
 * implementation without touching the edge guard.
 */
export interface TokenVerifier {
  verify(token: string): VerifiedToken;
  /** Reported for observability / JWKS metadata. */
  algorithm(): string;
}
