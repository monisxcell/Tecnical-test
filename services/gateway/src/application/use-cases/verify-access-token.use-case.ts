import { TokenVerifier, VerifiedToken } from '../ports/token-verifier.port';

/**
 * Coarse edge authentication: validates that a request carries a genuine access
 * token issued by auth-service (signature + iss/aud/exp, algorithm pinned)
 * before it is forwarded downstream. Verification is local, with no synchronous
 * call to auth per request (architecture doc 5.1/5.2). Fine-grained
 * authorization (admin, ownership) remains the responsibility of each service.
 */
export class VerifyAccessTokenUseCase {
  constructor(private readonly verifier: TokenVerifier) {}

  execute(token: string): VerifiedToken {
    return this.verifier.verify(token);
  }
}
