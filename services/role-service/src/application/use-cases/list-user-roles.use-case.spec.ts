import { Role } from '../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { InvalidUserIdError } from '../../domain/errors/domain-error';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { ListUserRolesUseCase } from './list-user-roles.use-case';
import {
  FakeLogger,
  InMemoryAssignmentRepository,
  InMemoryRoleRepository,
  InMemoryUserRolesCache,
  uuid,
} from './__testing__/fakes';

const USER = uuid(1);

function seedRole(repo: InMemoryRoleRepository, id: string, name: string): void {
  repo.seed(
    Role.create({
      id,
      name: RoleName.create(name),
      description: RoleDescription.create(''),
      permissions: [Permission.create('user:read')],
      now: new Date('2026-07-21T10:00:00Z'),
    }),
  );
}

describe('ListUserRolesUseCase', () => {
  let roles: InMemoryRoleRepository;
  let assignments: InMemoryAssignmentRepository;
  let cache: InMemoryUserRolesCache;
  let logger: FakeLogger;
  let useCase: ListUserRolesUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    assignments = new InMemoryAssignmentRepository();
    cache = new InMemoryUserRolesCache();
    logger = new FakeLogger();
    useCase = new ListUserRolesUseCase(roles, assignments, cache, logger);
  });

  it('builds the role set from the database on a cache miss and warms the cache', async () => {
    // Roles are seeded (and thus returned by findByIds) in a different order
    // than the assignments, so the result order can only come from the use case
    // re-ordering by assignment order.
    seedRole(roles, 'r-1', 'editor');
    seedRole(roles, 'r-2', 'viewer');
    seedRole(roles, 'r-3', 'auditor');
    // Newest assignment first once sorted by assignedAt DESC: r-2, r-3, r-1.
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-1',
        userId: UserId.create(USER),
        roleId: 'r-1',
        now: new Date('2026-07-21T10:00:00Z'),
      }),
    );
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-2',
        userId: UserId.create(USER),
        roleId: 'r-2',
        now: new Date('2026-07-21T12:00:00Z'),
      }),
    );
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-3',
        userId: UserId.create(USER),
        roleId: 'r-3',
        now: new Date('2026-07-21T11:00:00Z'),
      }),
    );

    const result = await useCase.execute(USER);
    expect(result.userId).toBe(USER);
    // Stable, deterministic order following assignedAt DESC.
    expect(result.roles.map((r) => r.name)).toEqual([
      'viewer',
      'auditor',
      'editor',
    ]);
    expect(cache.store.get(USER)).toBeDefined();
    expect(cache.setCalls).toBe(1);
  });

  it('logs and skips a dangling assignment (role no longer exists)', async () => {
    seedRole(roles, 'r-1', 'editor');
    // r-missing has an assignment but no matching role.
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-1',
        userId: UserId.create(USER),
        roleId: 'r-1',
        now: new Date('2026-07-21T10:00:00Z'),
      }),
    );
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-2',
        userId: UserId.create(USER),
        roleId: 'r-missing',
        now: new Date('2026-07-21T11:00:00Z'),
      }),
    );

    const result = await useCase.execute(USER);
    expect(result.roles.map((r) => r.name)).toEqual(['editor']);
    expect(
      logger.warns.some((w) => w.message.includes('Dangling role assignment')),
    ).toBe(true);
    expect(
      logger.warns.find((w) => w.message.includes('Dangling role assignment'))
        ?.context,
    ).toEqual({ userId: USER, roleId: 'r-missing' });
  });

  it('serves from cache when present (no DB read)', async () => {
    cache.store.set(USER, [
      {
        id: 'r-1',
        name: 'editor',
        description: '',
        permissions: ['user:read'],
        createdAt: '2026-07-21T10:00:00.000Z',
        updatedAt: '2026-07-21T10:00:00.000Z',
      },
    ]);
    const result = await useCase.execute(USER);
    expect(result.roles).toHaveLength(1);
    expect(cache.setCalls).toBe(0);
  });

  it('returns an empty list when the user has no roles', async () => {
    const result = await useCase.execute(USER);
    expect(result.roles).toEqual([]);
  });

  it('falls back to the database when the cache read fails', async () => {
    cache.failReads = true;
    const result = await useCase.execute(USER);
    expect(result.roles).toEqual([]);
    expect(logger.warns.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects an invalid user id', async () => {
    await expect(useCase.execute('nope')).rejects.toBeInstanceOf(
      InvalidUserIdError,
    );
  });
});
