import { Role } from '../../domain/entities/role.entity';
import {
  RoleInUseError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import {
  buildRoleEvent,
  RoleDeletedPayload,
} from '../../domain/events/role-events';
import { AssignmentRepository } from '../ports/assignment-repository.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { Clock, IdGenerator } from '../ports/support.port';

export interface DeleteRoleCommand {
  id: string;
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

export interface DeleteRoleResult {
  status: 'deleted';
}

/**
 * Deletes a role. The role must exist and must not be currently assigned to any
 * user (referential safety: assignments would otherwise dangle). Emits
 * `role.deleted` after removal.
 */
export class DeleteRoleUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AssignmentRepository,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: DeleteRoleCommand): Promise<DeleteRoleResult> {
    const role = await this.roles.findById(command.id);
    if (!role) {
      throw new RoleNotFoundError(command.id);
    }

    const assignedCount = await this.assignments.countByRole(role.id);
    if (assignedCount > 0) {
      throw new RoleInUseError(role.id, assignedCount);
    }

    await this.roles.delete(role.id);
    await this.emitDeleted(role, command);
    return { status: 'deleted' };
  }

  private async emitDeleted(
    role: Role,
    command: DeleteRoleCommand,
  ): Promise<void> {
    const event = buildRoleEvent<RoleDeletedPayload>({
      eventId: this.ids.uuid(),
      routingKey: RoleRoutingKeys.Deleted,
      occurredAt: this.clock.now(),
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        roleId: role.id,
        name: role.name.toString(),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(RoleRoutingKeys.Deleted, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${RoleRoutingKeys.Deleted}`, {
        error: (err as Error).message,
      });
    }
  }
}
