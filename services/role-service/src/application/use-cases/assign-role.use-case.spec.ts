import { Role } from '../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import {
  InvalidUserIdError,
  RoleAlreadyAssignedError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { AssignRoleUseCase } from './assign-role.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryAssignmentRepository,
  InMemoryRoleRepository,
  InMemoryUserRolesCache,
  RecordingEventPublisher,
  SequentialIdGenerator,
  uuid,
} from './__testing__/fakes';

const USER = uuid(1);

describe('AssignRoleUseCase', () => {
  let roles: InMemoryRoleRepository;
  let assignments: InMemoryAssignmentRepository;
  let cache: InMemoryUserRolesCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: AssignRoleUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    assignments = new InMemoryAssignmentRepository();
    cache = new InMemoryUserRolesCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new AssignRoleUseCase(
      roles,
      assignments,
      cache,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
    roles.seed(
      Role.create({
        id: 'r-1',
        name: RoleName.create('editor'),
        description: RoleDescription.create(''),
        permissions: [Permission.create('user:read')],
        now: new Date('2026-07-21T10:00:00Z'),
      }),
    );
  });

  it('assigns a role, invalidates the cache and emits role.assigned', async () => {
    const result = await useCase.execute({
      userId: USER,
      roleId: 'r-1',
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });

    expect(result).toEqual({ status: 'assigned', userId: USER, roleId: 'r-1' });
    expect(assignments.size).toBe(1);
    expect(cache.invalidateCalls).toEqual([USER]);

    expect(events.keys()).toEqual([RoleRoutingKeys.Assigned]);
    const event = events.last();
    expect(event?.eventType).toBe('role.assigned');
    expect(event?.actor).toEqual({ userId: 'admin-1', ip: '203.0.113.9' });
    expect(event?.payload).toEqual({
      userId: USER,
      roleId: 'r-1',
      roleName: 'editor',
    });
  });

  it('rejects an invalid user id', async () => {
    await expect(
      useCase.execute({
        userId: 'not-a-uuid',
        roleId: 'r-1',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidUserIdError);
  });

  it('throws when the role does not exist', async () => {
    await expect(
      useCase.execute({
        userId: USER,
        roleId: 'missing',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleNotFoundError);
  });

  it('rejects a duplicate assignment', async () => {
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-1',
        userId: UserId.create(USER),
        roleId: 'r-1',
        now: new Date(),
      }),
    );
    await expect(
      useCase.execute({
        userId: USER,
        roleId: 'r-1',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleAlreadyAssignedError);
    expect(assignments.size).toBe(1);
  });

  it('does not fail the write when publishing or cache invalidation throws', async () => {
    events.shouldThrow = true;
    cache.failWrites = true; // invalidate throws too
    const result = await useCase.execute({
      userId: USER,
      roleId: 'r-1',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(result.status).toBe('assigned');
    expect(assignments.size).toBe(1);
    expect(logger.warns.length).toBe(2);
  });
});
