import { Role } from '../../domain/entities/role.entity';
import {
  RoleAssignmentNotFoundError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import {
  buildRoleEvent,
  RoleRevokedPayload,
} from '../../domain/events/role-events';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { AssignmentRepository } from '../ports/assignment-repository.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { UserRolesCache } from '../ports/user-roles-cache.port';

export interface RevokeRoleCommand {
  userId: string;
  roleId: string;
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

export interface RevokeRoleResult {
  status: 'revoked';
  userId: string;
  roleId: string;
}

/**
 * Revokes a role from a user. The role must exist and the assignment must be
 * present (revoking a non-existent assignment is rejected explicitly). Emits
 * `role.revoked` and invalidates the user's cached role set.
 */
export class RevokeRoleUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AssignmentRepository,
    private readonly cache: UserRolesCache,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: RevokeRoleCommand): Promise<RevokeRoleResult> {
    const userId = UserId.create(command.userId);

    const role = await this.roles.findById(command.roleId);
    if (!role) {
      throw new RoleNotFoundError(command.roleId);
    }

    const assignment = await this.assignments.find(userId, role.id);
    if (!assignment) {
      throw new RoleAssignmentNotFoundError();
    }

    await this.assignments.delete(assignment.id);

    await this.invalidateCache(userId.toString());
    await this.emitRevoked(role, userId, command);

    return { status: 'revoked', userId: userId.toString(), roleId: role.id };
  }

  private async invalidateCache(userId: string): Promise<void> {
    try {
      await this.cache.invalidate(userId);
    } catch (err) {
      this.logger.warn('Failed to invalidate user roles cache on revoke', {
        userId,
        error: (err as Error).message,
      });
    }
  }

  private async emitRevoked(
    role: Role,
    userId: UserId,
    command: RevokeRoleCommand,
  ): Promise<void> {
    const event = buildRoleEvent<RoleRevokedPayload>({
      eventId: this.ids.uuid(),
      routingKey: RoleRoutingKeys.Revoked,
      occurredAt: this.clock.now(),
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        userId: userId.toString(),
        roleId: role.id,
        roleName: role.name.toString(),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(RoleRoutingKeys.Revoked, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${RoleRoutingKeys.Revoked}`, {
        error: (err as Error).message,
      });
    }
  }
}
