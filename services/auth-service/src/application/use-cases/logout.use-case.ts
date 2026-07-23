import { RefreshTokenStore } from '../ports/refresh-token-store.port';
import { TokenDenylist } from '../ports/token-denylist.port';
import { TokenSigner } from '../ports/token-signer.port';
import { Clock } from '../ports/support.port';

export interface LogoutCommand {
  accessToken: string;
  refreshToken?: string | null;
}

/**
 * Revokes the presented access token (and optionally its refresh token) by
 * adding the jti to the Redis denylist with a TTL equal to the token's
 * remaining lifetime. Invalid/expired tokens are treated as a no-op so logout
 * is idempotent.
 */
export class LogoutUseCase {
  constructor(
    private readonly signer: TokenSigner,
    private readonly denylist: TokenDenylist,
    private readonly refreshStore: RefreshTokenStore,
    private readonly clock: Clock,
  ) {}

  async execute(command: LogoutCommand): Promise<void> {
    await this.revokeAccess(command.accessToken);
    if (command.refreshToken) {
      await this.revokeRefresh(command.refreshToken);
    }
  }

  private async revokeAccess(token: string): Promise<void> {
    try {
      const claims = this.signer.verify(token, 'access');
      const ttl = this.remainingTtl(claims.expiresAt);
      if (ttl > 0) {
        await this.denylist.revoke(claims.jti, ttl);
      }
    } catch {
      // Already invalid/expired: nothing to revoke.
    }
  }

  private async revokeRefresh(token: string): Promise<void> {
    try {
      const claims = this.signer.verify(token, 'refresh');
      await this.refreshStore.revoke(claims.jti);
      const ttl = this.remainingTtl(claims.expiresAt);
      if (ttl > 0) {
        await this.denylist.revoke(claims.jti, ttl);
      }
    } catch {
      // Already invalid/expired: nothing to revoke.
    }
  }

  private remainingTtl(expiresAt: Date): number {
    return Math.max(
      0,
      Math.floor((expiresAt.getTime() - this.clock.now().getTime()) / 1000),
    );
  }
}
