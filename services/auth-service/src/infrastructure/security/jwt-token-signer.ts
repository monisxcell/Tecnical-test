import * as jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { InvalidTokenError } from '../../domain/errors/domain-error';
import {
  SignedToken,
  SignTokenInput,
  TokenSigner,
  TokenType,
  VerifiedToken,
} from '../../application/ports/token-signer.port';

export interface JwtSignerConfig {
  algorithm: string; // 'HS256' (dev) or 'RS256' (target)
  secret: string; // HS256 shared secret
  privateKey?: string; // RS256 private key (target)
  publicKey?: string; // RS256 public key (target)
  issuer: string;
  audience: string;
}

interface AuthJwtClaims extends jwt.JwtPayload {
  email: string;
  roles: string[];
  type: TokenType;
}

/**
 * JWT signer/verifier.
 *
 * Development uses HS256 with a shared secret (`JWT_SECRET`), which is what the
 * provided `.env.example` ships. The class is written so that switching to the
 * target RS256 + JWKS design (see architecture doc 5.1) only requires supplying
 * `privateKey`/`publicKey` and setting `algorithm=RS256`; use cases and the
 * rest of the app depend solely on the {@link TokenSigner} port and are
 * unaffected. Verification already selects the right key per algorithm and a
 * `kid` header is emitted to support future key rotation / JWKS publication.
 */
export class JwtTokenSigner implements TokenSigner {
  /** Minimum HS256 secret length (bytes). A 256-bit key matches HMAC-SHA256. */
  static readonly MIN_SECRET_BYTES = 32;

  private readonly kid = 'dev-hs256';

  constructor(private readonly config: JwtSignerConfig) {
    if (this.isHmac()) {
      if (!config.secret) {
        throw new Error('JWT_SECRET is required for HS256 signing');
      }
      // Fail closed on a weak secret rather than issuing forgeable tokens.
      if (Buffer.byteLength(config.secret, 'utf8') < JwtTokenSigner.MIN_SECRET_BYTES) {
        throw new Error(
          `JWT_SECRET must be at least ${JwtTokenSigner.MIN_SECRET_BYTES} bytes for HS256. ` +
            'Generate one with: openssl rand -base64 48',
        );
      }
    }
    if (!this.isHmac() && !(config.privateKey && config.publicKey)) {
      throw new Error(
        'RS256 signing requires JWT_PRIVATE_KEY and JWT_PUBLIC_KEY',
      );
    }
  }

  algorithm(): string {
    return this.config.algorithm;
  }

  sign(input: SignTokenInput): SignedToken {
    const jti = uuidv4();
    const nowSeconds = Math.floor(Date.now() / 1000);
    const expSeconds = nowSeconds + input.ttlSeconds;

    const payload: AuthJwtClaims = {
      email: input.email,
      roles: input.roles,
      type: input.type,
    };

    const token = jwt.sign(payload, this.signingKey(), {
      algorithm: this.config.algorithm as jwt.Algorithm,
      subject: input.subject,
      issuer: this.config.issuer,
      audience: this.config.audience,
      expiresIn: input.ttlSeconds,
      jwtid: jti,
      keyid: this.kid,
    });

    return {
      token,
      jti,
      expiresIn: input.ttlSeconds,
      expiresAt: new Date(expSeconds * 1000),
    };
  }

  verify(token: string, expected?: TokenType): VerifiedToken {
    let decoded: AuthJwtClaims;
    try {
      decoded = jwt.verify(token, this.verificationKey(), {
        algorithms: [this.config.algorithm as jwt.Algorithm],
        issuer: this.config.issuer,
        audience: this.config.audience,
      }) as AuthJwtClaims;
    } catch (err) {
      throw new InvalidTokenError((err as Error).message);
    }

    if (!decoded.sub || !decoded.jti || !decoded.exp) {
      throw new InvalidTokenError('Token is missing required claims');
    }
    if (expected && decoded.type !== expected) {
      throw new InvalidTokenError(
        `Expected a ${expected} token but received ${decoded.type}`,
      );
    }

    return {
      subject: decoded.sub,
      email: decoded.email,
      roles: decoded.roles ?? [],
      type: decoded.type,
      jti: decoded.jti,
      expiresAt: new Date(decoded.exp * 1000),
    };
  }

  private isHmac(): boolean {
    return this.config.algorithm.startsWith('HS');
  }

  private signingKey(): jwt.Secret {
    return this.isHmac()
      ? this.config.secret
      : (this.config.privateKey as string);
  }

  private verificationKey(): jwt.Secret {
    return this.isHmac()
      ? this.config.secret
      : (this.config.publicKey as string);
  }
}
