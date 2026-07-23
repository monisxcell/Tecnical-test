import { Role } from '../../domain/entities/role.entity';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import {
  RoleInUseError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { DeleteRoleUseCase } from './delete-role.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryAssignmentRepository,
  InMemoryRoleRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
  uuid,
} from './__testing__/fakes';

describe('DeleteRoleUseCase', () => {
  let roles: InMemoryRoleRepository;
  let assignments: InMemoryAssignmentRepository;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: DeleteRoleUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    assignments = new InMemoryAssignmentRepository();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new DeleteRoleUseCase(
      roles,
      assignments,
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

  it('deletes a role and emits role.deleted', async () => {
    const result = await useCase.execute({
      id: 'r-1',
      actorUserId: 'admin-1',
      ip: null,
      traceId: null,
    });
    expect(result.status).toBe('deleted');
    expect(roles.size).toBe(0);
    expect(events.keys()).toEqual([RoleRoutingKeys.Deleted]);
    expect(events.last()?.payload).toEqual({ roleId: 'r-1', name: 'editor' });
  });

  it('throws when the role is missing', async () => {
    await expect(
      useCase.execute({
        id: 'missing',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleNotFoundError);
  });

  it('refuses to delete a role that is still assigned', async () => {
    assignments.seed(
      UserRoleAssignment.create({
        id: 'a-1',
        userId: UserId.create(uuid(1)),
        roleId: 'r-1',
        now: new Date(),
      }),
    );
    await expect(
      useCase.execute({
        id: 'r-1',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleInUseError);
    expect(roles.size).toBe(1);
  });
});
