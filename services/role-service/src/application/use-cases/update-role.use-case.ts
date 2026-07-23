import { Role } from '../../domain/entities/role.entity';
import { RoleNotFoundError } from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import {
  buildRoleEvent,
  RoleUpdatedPayload,
} from '../../domain/events/role-events';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleView, toRoleView } from '../dto/role.view';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { Clock, IdGenerator } from '../ports/support.port';

export interface UpdateRoleCommand {
  id: string;
  description?: string;
  permissions?: string[];
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

/**
 * Updates a role's description and/or permission set. Validates permissions
 * against the catalog, persists only when something actually changed and emits
 * `role.updated` with the list of changed fields. A no-op update returns the
 * current view without writing or emitting.
 */
export class UpdateRoleUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateRoleCommand): Promise<RoleView> {
    const role = await this.roles.findById(command.id);
    if (!role) {
      throw new RoleNotFoundError(command.id);
    }

    const changes: {
      description?: RoleDescription;
      permissions?: Permission[];
    } = {};
    if (command.description !== undefined) {
      changes.description = RoleDescription.create(command.description);
    }
    if (command.permissions !== undefined) {
      changes.permissions = command.permissions.map((p) =>
        Permission.create(p),
      );
    }

    const changed = role.update(changes, this.clock.now());
    if (changed.length === 0) {
      return toRoleView(role);
    }

    await this.roles.save(role);
    await this.emitUpdated(role, changed, command);
    return toRoleView(role);
  }

  private async emitUpdated(
    role: Role,
    changed: string[],
    command: UpdateRoleCommand,
  ): Promise<void> {
    const event = buildRoleEvent<RoleUpdatedPayload>({
      eventId: this.ids.uuid(),
      routingKey: RoleRoutingKeys.Updated,
      occurredAt: this.clock.now(),
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        roleId: role.id,
        name: role.name.toString(),
        changed,
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(RoleRoutingKeys.Updated, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${RoleRoutingKeys.Updated}`, {
        error: (err as Error).message,
      });
    }
  }
}
