import { Role } from '../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import {
  RoleAlreadyAssignedError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import {
  buildRoleEvent,
  RoleAssignedPayload,
} from '../../domain/events/role-events';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { AssignmentRepository } from '../ports/assignment-repository.port';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { Clock, IdGenerator } from '../ports/support.port';
import { UserRolesCache } from '../ports/user-roles-cache.port';

export interface AssignRoleCommand {
  userId: string;
  roleId: string;
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

export interface AssignRoleResult {
  status: 'assigned';
  userId: string;
  roleId: string;
}

/**
 * Assigns a role to a user. The role must exist and the (userId, roleId) pair
 * must not already be assigned (idempotency is explicit: a duplicate assignment
 * is rejected). Emits `role.assigned` and invalidates the user's cached role
 * set so the next authorization read reflects the change (architecture doc
 * 3.3 / 5.5). auth-service reads these assignments to populate the `roles`
 * claim of the next token it issues.
 */
export class AssignRoleUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AssignmentRepository,
    private readonly cache: UserRolesCache,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: AssignRoleCommand): Promise<AssignRoleResult> {
    const userId = UserId.create(command.userId);

    const role = await this.roles.findById(command.roleId);
    if (!role) {
      throw new RoleNotFoundError(command.roleId);
    }

    const existing = await this.assignments.find(userId, role.id);
    if (existing) {
      throw new RoleAlreadyAssignedError();
    }

    const assignment = UserRoleAssignment.create({
      id: this.ids.uuid(),
      userId,
      roleId: role.id,
      now: this.clock.now(),
    });
    await this.assignments.save(assignment);

    await this.invalidateCache(userId.toString());
    await this.emitAssigned(role, userId, command);

    return { status: 'assigned', userId: userId.toString(), roleId: role.id };
  }

  private async invalidateCache(userId: string): Promise<void> {
    try {
      await this.cache.invalidate(userId);
    } catch (err) {
      this.logger.warn('Failed to invalidate user roles cache on assign', {
        userId,
        error: (err as Error).message,
      });
    }
  }

  private async emitAssigned(
    role: Role,
    userId: UserId,
    command: AssignRoleCommand,
  ): Promise<void> {
    const event = buildRoleEvent<RoleAssignedPayload>({
      eventId: this.ids.uuid(),
      routingKey: RoleRoutingKeys.Assigned,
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
      await this.events.publish(RoleRoutingKeys.Assigned, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${RoleRoutingKeys.Assigned}`, {
        error: (err as Error).message,
      });
    }
  }
}
