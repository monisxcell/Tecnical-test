import { User } from '../../domain/entities/user.entity';
import { EmailAlreadyInUseError } from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import {
  buildUserEvent,
  UserRegisteredPayload,
} from '../../domain/events/user-events';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import {
  toUserProfileView,
  UserProfileView,
} from '../dto/user-profile.view';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { UserCache } from '../ports/user-cache.port';
import { UserRepository } from '../ports/user-repository.port';

export interface CreateUserCommand {
  /**
   * Optional profile id. When provided (e.g. propagated by the gateway from an
   * auth-service registration), it aligns this profile with the credential
   * subject so both bounded contexts share the same user identifier. When
   * absent, a fresh UUID is generated.
   */
  id?: string;
  email: string;
  name: string;
  /** Authenticated caller that triggered the operation (for audit attribution). */
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

/**
 * Creates a new user profile. Enforces email uniqueness within the User context
 * and emits `user.registered`. Event publication is best-effort and off the
 * critical path (architecture doc 3.1): a broker failure never fails the write.
 */
export class CreateUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly cache: UserCache,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: CreateUserCommand): Promise<UserProfileView> {
    const email = Email.create(command.email);
    const name = UserName.create(command.name);

    const existing = await this.users.findByEmail(email);
    if (existing) {
      throw new EmailAlreadyInUseError();
    }

    const user = User.register({
      id: command.id ?? this.ids.uuid(),
      email,
      name,
      now: this.clock.now(),
    });
    await this.users.save(user);

    const view = toUserProfileView(user);
    await this.warmCache(view);
    await this.emitRegistered(user, command);

    return view;
  }

  private async warmCache(view: UserProfileView): Promise<void> {
    try {
      await this.cache.set(view);
    } catch (err) {
      this.logger.warn('Failed to warm user cache on create', {
        userId: view.id,
        error: (err as Error).message,
      });
    }
  }

  private async emitRegistered(
    user: User,
    command: CreateUserCommand,
  ): Promise<void> {
    const event = buildUserEvent<UserRegisteredPayload>({
      eventId: this.ids.uuid(),
      routingKey: UserRoutingKeys.Registered,
      occurredAt: this.clock.now(),
      // Attribute the event to the authenticated caller (non-repudiation), not
      // to the target profile; the target lives in the payload.
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        userId: user.id,
        email: user.email.masked(),
        name: user.name.toString(),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(UserRoutingKeys.Registered, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${UserRoutingKeys.Registered}`, {
        error: (err as Error).message,
      });
    }
  }
}
