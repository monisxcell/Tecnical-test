import { Role } from '../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import {
  RoleAssignmentNotFoundError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { RevokeRoleUseCase } from './revoke-role.use-case';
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

describe('RevokeRoleUseCase', () => {
  let roles: InMemoryRoleRepository;
  let assignments: InMemoryAssignmentRepository;
  let cache: InMemoryUserRolesCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: RevokeRoleUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    assignments = new InMemoryAssignmentRepository();
    cache = new InMemoryUserRolesCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new RevokeRoleUseCase(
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

  it('revokes an existing assignment and emits role.revoked', async () => {
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-1',
        userId: UserId.create(USER),
        roleId: 'r-1',
        now: new Date(),
      }),
    );

    const result = await useCase.execute({
      userId: USER,
      roleId: 'r-1',
      actorUserId: 'admin-1',
      ip: null,
      traceId: 'trace-1',
    });

    expect(result).toEqual({ status: 'revoked', userId: USER, roleId: 'r-1' });
    expect(assignments.size).toBe(0);
    expect(cache.invalidateCalls).toEqual([USER]);
    expect(events.keys()).toEqual([RoleRoutingKeys.Revoked]);
    expect(events.last()?.payload).toEqual({
      userId: USER,
      roleId: 'r-1',
      roleName: 'editor',
    });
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

  it('throws when the assignment does not exist', async () => {
    await expect(
      useCase.execute({
        userId: USER,
        roleId: 'r-1',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleAssignmentNotFoundError);
  });
});
