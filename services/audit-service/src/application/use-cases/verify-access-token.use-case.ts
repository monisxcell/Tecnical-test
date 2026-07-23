import {
  TokenVerifier,
  VerifiedToken,
} from '../ports/token-verifier.port';

/**
 * Validates an access token issued by auth-service. Verification is local
 * (signature + iss/aud/exp claims, algorithm pinned) with no synchronous call
 * to auth per request, mirroring the distributed validation every service
 * performs (architecture doc 5.1).
 */
export class VerifyAccessTokenUseCase {
  constructor(private readonly verifier: TokenVerifier) {}

  execute(token: string): VerifiedToken {
    return this.verifier.verify(token);
  }
}
