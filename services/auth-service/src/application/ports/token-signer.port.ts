export type TokenType = 'access' | 'refresh';

export interface SignTokenInput {
  subject: string;
  email: string;
  roles: string[];
  type: TokenType;
  ttlSeconds: number;
}

export interface SignedToken {
  token: string;
  jti: string;
  expiresIn: number; // seconds
  expiresAt: Date;
}

export interface VerifiedToken {
  subject: string;
  email: string;
  roles: string[];
  type: TokenType;
  jti: string;
  expiresAt: Date;
}

/**
 * Abstracts JWT signing/verification. The current implementation uses HS256
 * (shared secret) for local development; the port is algorithm-agnostic so it
 * can be swapped for an RS256/JWKS implementation without touching use cases.
 */
export interface TokenSigner {
  sign(input: SignTokenInput): SignedToken;
  verify(token: string, expected?: TokenType): VerifiedToken;
  /** Reported for observability / JWKS metadata. */
  algorithm(): string;
}
