import { InvalidTokenError } from '../../domain/errors/domain-error';
import { TokenDenylist } from '../ports/token-denylist.port';
import { TokenSigner, VerifiedToken } from '../ports/token-signer.port';

/**
 * Validates an access token: verifies signature/claims locally and checks the
 * revocation denylist. This mirrors the distributed validation every service
 * performs (see architecture doc 5.1); exposed here so the gateway or clients
 * can introspect a token.
 */
export class ValidateTokenUseCase {
  constructor(
    private readonly signer: TokenSigner,
    private readonly denylist: TokenDenylist,
  ) {}

  async execute(token: string): Promise<VerifiedToken> {
    const claims = this.signer.verify(token, 'access');
    if (await this.denylist.isRevoked(claims.jti)) {
      throw new InvalidTokenError('Token has been revoked');
    }
    return claims;
  }
}
