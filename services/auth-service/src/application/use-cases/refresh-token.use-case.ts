import { InvalidTokenError } from '../../domain/errors/domain-error';
import {
  buildAuthEvent,
  TokenRefreshedPayload,
} from '../../domain/events/auth-events';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { AuthConfig } from '../ports/auth-config.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RefreshTokenStore } from '../ports/refresh-token-store.port';
import { TokenDenylist } from '../ports/token-denylist.port';
import { TokenSigner } from '../ports/token-signer.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { TokenPair } from './token-pair';

export interface RefreshCommand {
  refreshToken: string;
  ip: string | null;
  traceId: string | null;
}

/**
 * Rotates a refresh token: validates the presented token, atomically consumes
 * it and issues a fresh access + refresh pair. Rotation limits the blast radius
 * of a leaked refresh token. Emits `auth.token.refreshed`.
 *
 * The consume step is atomic (single Redis GETDEL), so two concurrent refreshes
 * with the same token cannot both rotate. If a token that passed signature and
 * denylist checks is already gone from the store, it is treated as reuse of an
 * already-rotated token: the whole refresh-token family for that subject is
 * revoked (OWASP refresh-token rotation / reuse detection).
 */
export class RefreshTokenUseCase {
  constructor(
    private readonly signer: TokenSigner,
    private readonly refreshStore: RefreshTokenStore,
    private readonly denylist: TokenDenylist,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly config: AuthConfig,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: RefreshCommand): Promise<TokenPair> {
    const claims = this.signer.verify(command.refreshToken, 'refresh');

    if (await this.denylist.isRevoked(claims.jti)) {
      throw new InvalidTokenError('Refresh token has been revoked');
    }

    // Atomically claim the jti. A null result means the token was already
    // consumed -> reuse of a rotated token -> revoke the whole family.
    const ownerId = await this.refreshStore.consume(claims.jti);
    if (ownerId === null) {
      await this.refreshStore.revokeAllForUser(claims.subject);
      this.logger.warn('Refresh token reuse detected; revoking token family', {
        userId: claims.subject,
      });
      throw new InvalidTokenError('Refresh token has already been used');
    }

    // Belt-and-suspenders: denylist the old jti for its remaining lifetime.
    const remaining = this.remainingTtl(claims.expiresAt);
    if (remaining > 0) {
      await this.denylist.revoke(claims.jti, remaining);
    }

    const access = this.signer.sign({
      subject: claims.subject,
      email: claims.email,
      roles: claims.roles,
      type: 'access',
      ttlSeconds: this.config.accessTtlSeconds,
    });
    const refresh = this.signer.sign({
      subject: claims.subject,
      email: claims.email,
      roles: claims.roles,
      type: 'refresh',
      ttlSeconds: this.config.refreshTtlSeconds,
    });
    await this.refreshStore.save(
      refresh.jti,
      claims.subject,
      this.config.refreshTtlSeconds,
    );

    await this.emitRefreshed(claims.subject, refresh.jti, command);

    return {
      accessToken: access.token,
      refreshToken: refresh.token,
      tokenType: 'Bearer',
      expiresIn: access.expiresIn,
    };
  }

  private remainingTtl(expiresAt: Date): number {
    return Math.max(
      0,
      Math.floor((expiresAt.getTime() - this.clock.now().getTime()) / 1000),
    );
  }

  private async emitRefreshed(
    userId: string,
    refreshJti: string,
    command: RefreshCommand,
  ): Promise<void> {
    const event = buildAuthEvent<TokenRefreshedPayload>({
      eventId: this.ids.uuid(),
      routingKey: AuthRoutingKeys.TokenRefreshed,
      occurredAt: this.clock.now(),
      actor: { userId, ip: command.ip },
      payload: { userId, refreshTokenId: refreshJti },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(AuthRoutingKeys.TokenRefreshed, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${AuthRoutingKeys.TokenRefreshed}`, {
        error: (err as Error).message,
      });
    }
  }
}
