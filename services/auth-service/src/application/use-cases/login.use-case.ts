import { Credential } from '../../domain/entities/credential.entity';
import { InvalidCredentialsError } from '../../domain/errors/domain-error';
import {
  buildAuthEvent,
  LoginFailedPayload,
  LoginSucceededPayload,
} from '../../domain/events/auth-events';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { Email } from '../../domain/value-objects/email.vo';
import { AuthConfig } from '../ports/auth-config.port';
import { CredentialRepository } from '../ports/credential-repository.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { PasswordHasher } from '../ports/password-hasher.port';
import { RefreshTokenStore } from '../ports/refresh-token-store.port';
import { RolesProvider } from '../ports/roles-provider.port';
import { TokenSigner } from '../ports/token-signer.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { TokenPair } from './token-pair';

export interface LoginCommand {
  email: string;
  password: string;
  ip: string | null;
  traceId: string | null;
}

/**
 * Authenticates a subject and issues an access + refresh token pair. Emits
 * `auth.login.succeeded` / `auth.login.failed` for auditing. Event publication
 * is best-effort and never blocks the authentication result.
 */
export class LoginUseCase {
  constructor(
    private readonly credentials: CredentialRepository,
    private readonly hasher: PasswordHasher,
    private readonly signer: TokenSigner,
    private readonly refreshStore: RefreshTokenStore,
    private readonly events: EventPublisher,
    private readonly roles: RolesProvider,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly config: AuthConfig,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: LoginCommand): Promise<TokenPair> {
    const email = Email.create(command.email);
    const credential = await this.credentials.findByEmail(email);

    if (!credential) {
      // Uniform response time: run a dummy verify so an absent account is not
      // distinguishable from a wrong password by timing (anti-enumeration).
      await this.hasher.dummyVerify(command.password);
      await this.emitFailure(email, 'unknown_email', command);
      throw new InvalidCredentialsError();
    }

    const matches = await this.hasher.verify(
      credential.passwordHash,
      command.password,
    );
    if (!matches) {
      await this.emitFailure(email, 'bad_password', command);
      throw new InvalidCredentialsError();
    }

    const roles = await this.resolveRoles(credential.id);
    const pair = this.issueTokens(credential, roles);
    await this.refreshStore.save(
      pair.refreshJti,
      credential.id,
      this.config.refreshTtlSeconds,
    );

    await this.emitSuccess(credential, command);

    return pair.tokens;
  }

  /**
   * Resolves the user's roles from role-service for the `roles` claim. Best
   * effort: if role-service is unreachable/slow the token is still issued with
   * an empty role set (never blocks authentication); a warning is logged.
   */
  private async resolveRoles(userId: string): Promise<string[]> {
    try {
      return await this.roles.getRolesForUser(userId);
    } catch (err) {
      this.logger.warn(
        'Failed to resolve roles from role-service; issuing token with empty roles',
        { userId, error: (err as Error).message },
      );
      return [];
    }
  }

  private issueTokens(
    credential: Credential,
    roles: string[],
  ): {
    tokens: TokenPair;
    refreshJti: string;
  } {
    const access = this.signer.sign({
      subject: credential.id,
      email: credential.email.toString(),
      roles,
      type: 'access',
      ttlSeconds: this.config.accessTtlSeconds,
    });
    const refresh = this.signer.sign({
      subject: credential.id,
      email: credential.email.toString(),
      roles,
      type: 'refresh',
      ttlSeconds: this.config.refreshTtlSeconds,
    });
    return {
      tokens: {
        accessToken: access.token,
        refreshToken: refresh.token,
        tokenType: 'Bearer',
        expiresIn: access.expiresIn,
      },
      refreshJti: refresh.jti,
    };
  }

  private async emitSuccess(
    credential: Credential,
    command: LoginCommand,
  ): Promise<void> {
    const event = buildAuthEvent<LoginSucceededPayload>({
      eventId: this.ids.uuid(),
      routingKey: AuthRoutingKeys.LoginSucceeded,
      occurredAt: this.clock.now(),
      actor: { userId: credential.id, ip: command.ip },
      payload: {
        userId: credential.id,
        email: credential.email.masked(),
      },
      traceId: command.traceId,
    });
    await this.safePublish(AuthRoutingKeys.LoginSucceeded, event);
  }

  private async emitFailure(
    email: Email,
    reason: LoginFailedPayload['reason'],
    command: LoginCommand,
  ): Promise<void> {
    const event = buildAuthEvent<LoginFailedPayload>({
      eventId: this.ids.uuid(),
      routingKey: AuthRoutingKeys.LoginFailed,
      occurredAt: this.clock.now(),
      actor: { userId: null, ip: command.ip },
      payload: { email: email.masked(), reason },
      traceId: command.traceId,
    });
    await this.safePublish(AuthRoutingKeys.LoginFailed, event);
  }

  private async safePublish(
    routingKey: string,
    event: Parameters<EventPublisher['publish']>[1],
  ): Promise<void> {
    try {
      await this.events.publish(routingKey, event);
    } catch (err) {
      // Auditing is off the critical path: log and continue.
      this.logger.warn(`Failed to publish ${routingKey}`, {
        error: (err as Error).message,
      });
    }
  }
}
