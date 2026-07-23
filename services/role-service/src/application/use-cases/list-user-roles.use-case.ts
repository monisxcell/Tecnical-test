import { UserId } from '../../domain/value-objects/user-id.vo';
import { RoleView, toRoleView } from '../dto/role.view';
import { AssignmentRepository } from '../ports/assignment-repository.port';
import { LoggerPort } from '../ports/logger.port';
import { RoleRepository } from '../ports/role-repository.port';
import { UserRolesCache } from '../ports/user-roles-cache.port';

export interface ListUserRolesResult {
  userId: string;
  roles: RoleView[];
}

/**
 * Returns every role currently assigned to a user, using a cache-aside strategy
 * (architecture doc 5.5): the user's role set is served from Redis when present
 * and rebuilt from PostgreSQL on a miss. This is the read path authorization
 * decisions rely on. Cache failures degrade gracefully to the database.
 */
export class ListUserRolesUseCase {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AssignmentRepository,
    private readonly cache: UserRolesCache,
    private readonly logger: LoggerPort,
  ) {}

  async execute(rawUserId: string): Promise<ListUserRolesResult> {
    const userId = UserId.create(rawUserId);

    const cached = await this.readCache(userId.toString());
    if (cached) {
      return { userId: userId.toString(), roles: cached };
    }

    const assignments = await this.assignments.listByUser(userId);
    const roleIds = assignments.map((a) => a.roleId);
    const roles = await this.roles.findByIds(roleIds);

    // `findByIds` (SQL IN clause) returns rows in an arbitrary order, so re-order
    // the views to follow the assignment order (assignedAt DESC) for a stable,
    // deterministic response. A roleId without a matching role means a dangling
    // assignment (its role was removed out of band); surface it rather than
    // dropping it silently.
    const viewsById = new Map(roles.map((role) => [role.id, toRoleView(role)]));
    const views: RoleView[] = [];
    for (const roleId of roleIds) {
      const view = viewsById.get(roleId);
      if (view) {
        views.push(view);
      } else {
        this.logger.warn('Dangling role assignment: role no longer exists', {
          userId: userId.toString(),
          roleId,
        });
      }
    }

    await this.writeCache(userId.toString(), views);
    return { userId: userId.toString(), roles: views };
  }

  private async readCache(userId: string): Promise<RoleView[] | null> {
    try {
      return await this.cache.get(userId);
    } catch (err) {
      this.logger.warn('User roles cache read failed; falling back to database', {
        userId,
        error: (err as Error).message,
      });
      return null;
    }
  }

  private async writeCache(userId: string, views: RoleView[]): Promise<void> {
    try {
      await this.cache.set(userId, views);
    } catch (err) {
      this.logger.warn('User roles cache write failed', {
        userId,
        error: (err as Error).message,
      });
    }
  }
}
