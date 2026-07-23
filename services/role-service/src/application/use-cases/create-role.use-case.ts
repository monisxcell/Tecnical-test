import { Role } from '../../domain/entities/role.entity';
import { RoleNameAlreadyInUseError } from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import {
  buildRoleEvent,
  RoleCreatedPayload,
} from '../../domain/events/role-events';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { RoleView, toRoleView } from '../dto/role.view';
import { EventPublisher } from '../ports/event-publisher.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { Clock, IdGenerator } from '../ports/support.port';

export interface CreateRoleCommand {
  name: string;
  description?: string;
  permissions?: string[];
  actorUserId: string | null;
  ip: string | null;
  traceId: string | null;
}

/**
 * Creates a new role. Enforces name uniqueness within the Authorization context
 * and validates every requested permission against the closed catalog. Emits
 * `role.created` (best-effort, off the critical path per architecture doc 3.1).
 */
export class CreateRoleUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly events: EventPublisher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: CreateRoleCommand): Promise<RoleView> {
    const name = RoleName.create(command.name);
    const description = RoleDescription.create(command.description);
    const permissions = (command.permissions ?? []).map((p) =>
      Permission.create(p),
    );

    const existing = await this.roles.findByName(name);
    if (existing) {
      throw new RoleNameAlreadyInUseError(name.toString());
    }

    const role = Role.create({
      id: this.ids.uuid(),
      name,
      description,
      permissions,
      now: this.clock.now(),
    });
    await this.roles.save(role);

    await this.emitCreated(role, command);
    return toRoleView(role);
  }

  private async emitCreated(
    role: Role,
    command: CreateRoleCommand,
  ): Promise<void> {
    const event = buildRoleEvent<RoleCreatedPayload>({
      eventId: this.ids.uuid(),
      routingKey: RoleRoutingKeys.Created,
      occurredAt: this.clock.now(),
      actor: { userId: command.actorUserId, ip: command.ip },
      payload: {
        roleId: role.id,
        name: role.name.toString(),
        permissions: role.permissions.map((p) => p.toString()),
      },
      traceId: command.traceId,
    });
    try {
      await this.events.publish(RoleRoutingKeys.Created, event);
    } catch (err) {
      this.logger.warn(`Failed to publish ${RoleRoutingKeys.Created}`, {
        error: (err as Error).message,
      });
    }
  }
}
