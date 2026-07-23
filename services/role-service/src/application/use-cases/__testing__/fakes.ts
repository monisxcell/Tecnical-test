import { Role } from '../../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../../domain/entities/user-role-assignment.entity';
import { DomainEvent } from '../../../domain/events/domain-event';
import { UserId } from '../../../domain/value-objects/user-id.vo';
import { RoleView } from '../../dto/role.view';
import { AssignmentRepository } from '../../ports/assignment-repository.port';
import { EventPublisher } from '../../ports/event-publisher.port';
import { LoggerPort } from '../../ports/logger.port';
import { RoleName } from '../../../domain/value-objects/role-name.vo';
import {
  Page,
  PageQuery,
  RoleRepository,
} from '../../ports/role-repository.port';
import { Clock, IdGenerator } from '../../ports/support.port';
import { UserRolesCache } from '../../ports/user-roles-cache.port';

export class InMemoryRoleRepository implements RoleRepository {
  private readonly byId = new Map<string, Role>();

  seed(role: Role): void {
    this.byId.set(role.id, role);
  }

  async findById(id: string): Promise<Role | null> {
    return this.byId.get(id) ?? null;
  }

  async findByName(name: RoleName): Promise<Role | null> {
    for (const role of this.byId.values()) {
      if (role.name.equals(name)) return role;
    }
    return null;
  }

  async findByIds(ids: string[]): Promise<Role[]> {
    // Return in the repository's own (insertion) order, not the requested order,
    // mirroring the arbitrary ordering of a SQL `IN` clause.
    const wanted = new Set(ids);
    return Array.from(this.byId.values()).filter((r) => wanted.has(r.id));
  }

  async list(query: PageQuery): Promise<Page<Role>> {
    const all = Array.from(this.byId.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const items = all.slice(query.offset, query.offset + query.limit);
    return { items, total: all.length, offset: query.offset, limit: query.limit };
  }

  async save(role: Role): Promise<void> {
    this.byId.set(role.id, role);
  }

  async delete(id: string): Promise<void> {
    this.byId.delete(id);
  }

  get size(): number {
    return this.byId.size;
  }
}

export class InMemoryAssignmentRepository implements AssignmentRepository {
  private readonly byId = new Map<string, UserRoleAssignment>();

  seed(assignment: UserRoleAssignment): void {
    this.byId.set(assignment.id, assignment);
  }

  async find(
    userId: UserId,
    roleId: string,
  ): Promise<UserRoleAssignment | null> {
    for (const a of this.byId.values()) {
      if (a.userId.equals(userId) && a.roleId === roleId) return a;
    }
    return null;
  }

  async listByUser(userId: UserId): Promise<UserRoleAssignment[]> {
    // Mirror the TypeORM repository: newest assignment first (assignedAt DESC).
    return Array.from(this.byId.values())
      .filter((a) => a.userId.equals(userId))
      .sort((a, b) => b.assignedAt.getTime() - a.assignedAt.getTime());
  }

  async countByRole(roleId: string): Promise<number> {
    return Array.from(this.byId.values()).filter((a) => a.roleId === roleId)
      .length;
  }

  async save(assignment: UserRoleAssignment): Promise<void> {
    this.byId.set(assignment.id, assignment);
  }

  async delete(id: string): Promise<void> {
    this.byId.delete(id);
  }

  get size(): number {
    return this.byId.size;
  }
}

export class InMemoryUserRolesCache implements UserRolesCache {
  public readonly store = new Map<string, RoleView[]>();
  public failReads = false;
  public failWrites = false;
  public getCalls = 0;
  public setCalls = 0;
  public invalidateCalls: string[] = [];

  async get(userId: string): Promise<RoleView[] | null> {
    this.getCalls += 1;
    if (this.failReads) throw new Error('cache read down');
    return this.store.get(userId) ?? null;
  }

  async set(userId: string, roles: RoleView[]): Promise<void> {
    this.setCalls += 1;
    if (this.failWrites) throw new Error('cache write down');
    this.store.set(userId, roles);
  }

  async invalidate(userId: string): Promise<void> {
    this.invalidateCalls.push(userId);
    if (this.failWrites) throw new Error('cache invalidate down');
    this.store.delete(userId);
  }
}

export class RecordingEventPublisher implements EventPublisher {
  public readonly published: Array<{
    routingKey: string;
    event: DomainEvent<unknown>;
  }> = [];
  public shouldThrow = false;

  async publish(routingKey: string, event: DomainEvent<unknown>): Promise<void> {
    if (this.shouldThrow) {
      throw new Error('broker down');
    }
    this.published.push({ routingKey, event });
  }

  keys(): string[] {
    return this.published.map((p) => p.routingKey);
  }

  last(): DomainEvent<unknown> | undefined {
    return this.published[this.published.length - 1]?.event;
  }
}

export class FakeLogger implements LoggerPort {
  public readonly warns: Array<{ message: string; context?: object }> = [];
  public readonly errors: Array<{ message: string; context?: object }> = [];
  warn(message: string, context?: Record<string, unknown>): void {
    this.warns.push({ message, context });
  }
  error(message: string, context?: Record<string, unknown>): void {
    this.errors.push({ message, context });
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private n = 0;
  uuid(): string {
    return `id-${++this.n}`;
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

/** A syntactically valid UUID v4 suffix helper for tests. */
export function uuid(n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `ce29b1a0-0000-4000-8000-${hex}`;
}
