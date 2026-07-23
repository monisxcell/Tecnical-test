import { User } from '../../domain/entities/user.entity';
import { UserNotFoundError } from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import {
  buildUserEvent,
  UserUpdatedPayload,
} from '../../domain/events/user-events';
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

export interface UpdateUserCommand {
  id: string;
  name?: string;
  active?: boolean;
  /** Authenticated caller that triggered the operation (for audit attribution). */
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

/**
 * Updates a user profile (name and/or active flag). Invalidates the cached
 * profile and emits `user.updated` with the list of changed fields. A no-op
 * update (nothing actually changed) still returns the current view but neither
 * writes nor emits an event.
 */
export class UpdateUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly cache: UserCache,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateUserCommand): Promise<UserProfileView> {
    const user = await this.users.findById(command.id);
    if (!user) {
      throw new UserNotFoundError(command.id);
    }

    const changes: { name?: UserName; active?: boolean } = {};
    if (command.name !== undefined) {
      changes.name = UserName.create(command.name);
    }
    if (command.active !== undefined) {
      changes.active = command.active;
    }

    const changed = user.updateProfile(changes, this.clock.now());
    if (changed.length === 0) {
      return toUserProfileView(user);
    }

    await this.users.save(user);
    await this.invalidateCache(user.id);
    await this.emitUpdated(user, changed, command);

    return toUserProfileView(user);
  }

  private async invalidateCache(id: string): Promise<void> {
    try {
      await this.cache.invalidate(id);
    } catch (err) {
      this.logger.warn('Failed to invalidate user cache on update', {
        userId: id,
        error: (err as Error).message,
      });
    }
  }

  private async emitUpdated(
    user: User,
    changed: string[],
    command: UpdateUserCommand,
  ): Promise<void> {
    const event = buildUserEvent<UserUpdatedPayload>({
      eventId: this.ids.uuid(),
      routingKey: UserRoutingKeys.Updated,
      occurredAt: this.clock.now(),
      // Attribute the event to the authenticated caller; the target is in payload.
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        userId: user.id,
        email: user.email.masked(),
        changed,
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(UserRoutingKeys.Updated, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${UserRoutingKeys.Updated}`, {
        error: (err as Error).message,
      });
    }
  }
}
