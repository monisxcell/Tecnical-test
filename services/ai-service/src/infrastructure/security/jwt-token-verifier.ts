import * as jwt from 'jsonwebtoken';
import {
  TokenVerifier,
  VerifiedToken,
} from '../../application/ports/token-verifier.port';
import { InvalidTokenError } from '../../domain/errors/domain-error';

export interface JwtVerifierConfig {
  algorithm: string; // 'HS256' (dev) or 'RS256' (target)
  secret: string; // HS256 shared secret
  publicKey?: string; // RS256 public key (target)
  issuer: string;
  audience: string;
}

interface AccessTokenClaims extends jwt.JwtPayload {
  email?: string;
  roles?: string[];
  type?: string;
}

/**
 * Verifies access tokens produced by auth-service. Distributed validation
 * (architecture doc 5.1): signature and claims are checked locally, without
 * calling auth per request. Identical contract to the other services.
 *
 * Security notes:
 * - the accepted algorithm is pinned (`algorithms: [alg]`), so a token with
 *   `alg: none` or a mismatched algorithm is rejected (no algorithm confusion);
 * - `iss` and `aud` are enforced and `exp` is validated by the library;
 * - refresh tokens are rejected (only `type: access` may authorize calls).
 */
export class JwtTokenVerifier implements TokenVerifier {
  static readonly MIN_SECRET_BYTES = 32;

  constructor(private readonly config: JwtVerifierConfig) {
    if (this.isHmac()) {
      if (!config.secret) {
        throw new Error('JWT_SECRET is required for HS256 verification');
      }
      if (
        Buffer.byteLength(config.secret, 'utf8') <
        JwtTokenVerifier.MIN_SECRET_BYTES
      ) {
        throw new Error(
          `JWT_SECRET must be at least ${JwtTokenVerifier.MIN_SECRET_BYTES} bytes for HS256. ` +
            'It must match the secret used by auth-service.',
        );
      }
    } else if (!config.publicKey) {
      throw new Error('RS256 verification requires JWT_PUBLIC_KEY');
    }
  }

  algorithm(): string {
    return this.config.algorithm;
  }

  verify(token: string): VerifiedToken {
    let decoded: AccessTokenClaims;
    try {
      decoded = jwt.verify(token, this.verificationKey(), {
        algorithms: [this.config.algorithm as jwt.Algorithm],
        issuer: this.config.issuer,
        audience: this.config.audience,
      }) as AccessTokenClaims;
    } catch (err) {
      throw new InvalidTokenError((err as Error).message);
    }

    if (!decoded.sub || !decoded.jti || !decoded.exp) {
      throw new InvalidTokenError('Token is missing required claims');
    }
    if (decoded.type && decoded.type !== 'access') {
      throw new InvalidTokenError('An access token is required');
    }

    return {
      subject: decoded.sub,
      email: decoded.email ?? '',
      roles: decoded.roles ?? [],
      jti: decoded.jti,
      expiresAt: new Date(decoded.exp * 1000),
    };
  }

  private isHmac(): boolean {
    return this.config.algorithm.startsWith('HS');
  }

  private verificationKey(): jwt.Secret {
    return this.isHmac()
      ? this.config.secret
      : (this.config.publicKey as string);
  }
}
