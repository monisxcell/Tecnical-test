import { Role } from '../../domain/entities/role.entity';
import {
  InvalidPermissionError,
  RoleNotFoundError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { UpdateRoleUseCase } from './update-role.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryRoleRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('UpdateRoleUseCase', () => {
  let roles: InMemoryRoleRepository;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: UpdateRoleUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new UpdateRoleUseCase(
      roles,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T11:00:00Z')),
      logger,
    );
    roles.seed(
      Role.create({
        id: 'r-1',
        name: RoleName.create('editor'),
        description: RoleDescription.create('Old'),
        permissions: [Permission.create('user:read')],
        now: new Date('2026-07-21T10:00:00Z'),
      }),
    );
  });

  it('updates permissions and description and emits role.updated', async () => {
    const view = await useCase.execute({
      id: 'r-1',
      description: 'New desc',
      permissions: ['role:read', 'role:write'],
      actorUserId: 'admin-1',
      ip: null,
      traceId: 'trace-1',
    });

    expect(view.description).toBe('New desc');
    expect(view.permissions).toEqual(['role:read', 'role:write']);

    const event = events.last();
    expect(event?.eventType).toBe(RoleRoutingKeys.Updated);
    expect((event?.payload as { changed: string[] }).changed.sort()).toEqual([
      'description',
      'permissions',
    ]);
  });

  it('is a no-op when nothing changed (no write, no event)', async () => {
    const view = await useCase.execute({
      id: 'r-1',
      description: 'Old',
      permissions: ['user:read'],
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.description).toBe('Old');
    expect(events.published).toHaveLength(0);
  });

  it('throws when the role is missing', async () => {
    await expect(
      useCase.execute({
        id: 'missing',
        description: 'x',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleNotFoundError);
  });

  it('rejects an unknown permission', async () => {
    await expect(
      useCase.execute({
        id: 'r-1',
        permissions: ['not:real'],
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidPermissionError);
  });

  it('does not fail when event publishing throws', async () => {
    events.shouldThrow = true;
    await useCase.execute({
      id: 'r-1',
      description: 'Another',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(logger.warns.length).toBe(1);
  });
});
