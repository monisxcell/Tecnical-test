import { User } from '../../domain/entities/user.entity';
import { UserNotFoundError } from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import {
  buildUserEvent,
  UserDeletedPayload,
} from '../../domain/events/user-events';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { UserCache } from '../ports/user-cache.port';
import { UserRepository } from '../ports/user-repository.port';

export interface DeleteUserCommand {
  id: string;
  /** Authenticated caller that triggered the operation (for audit attribution). */
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

export interface DeleteUserResult {
  status: 'deleted';
}

/**
 * Soft-deletes (deactivates) a user profile. Marking the profile inactive keeps
 * an auditable trail while removing it from active listings. Invalidates the
 * cache and emits `user.deleted`. Deactivating an already-inactive profile is
 * rejected by the aggregate to keep the operation idempotent and explicit.
 */
export class DeleteUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly cache: UserCache,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: DeleteUserCommand): Promise<DeleteUserResult> {
    const user = await this.users.findById(command.id);
    if (!user) {
      throw new UserNotFoundError(command.id);
    }

    user.deactivate(this.clock.now());
    await this.users.save(user);
    await this.invalidateCache(user.id);
    await this.emitDeleted(user, command);

    return { status: 'deleted' };
  }

  private async invalidateCache(id: string): Promise<void> {
    try {
      await this.cache.invalidate(id);
    } catch (err) {
      this.logger.warn('Failed to invalidate user cache on delete', {
        userId: id,
        error: (err as Error).message,
      });
    }
  }

  private async emitDeleted(
    user: User,
    command: DeleteUserCommand,
  ): Promise<void> {
    const event = buildUserEvent<UserDeletedPayload>({
      eventId: this.ids.uuid(),
      routingKey: UserRoutingKeys.Deleted,
      occurredAt: this.clock.now(),
      // Attribute the event to the authenticated caller; the target is in payload.
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        userId: user.id,
        email: user.email.masked(),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(UserRoutingKeys.Deleted, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${UserRoutingKeys.Deleted}`, {
        error: (err as Error).message,
      });
    }
  }
}
