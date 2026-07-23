import {
  InvalidPermissionError,
  InvalidRoleNameError,
  RoleNameAlreadyInUseError,
} from '../../domain/errors/domain-error';
import { RoleRoutingKeys } from '../../domain/events/domain-event';
import { CreateRoleUseCase } from './create-role.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryRoleRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('CreateRoleUseCase', () => {
  let roles: InMemoryRoleRepository;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: CreateRoleUseCase;

  beforeEach(() => {
    roles = new InMemoryRoleRepository();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new CreateRoleUseCase(
      roles,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
  });

  it('creates a role and emits role.created', async () => {
    const view = await useCase.execute({
      name: 'Editor',
      description: '  Content editors ',
      permissions: ['user:read', 'user:write'],
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });

    expect(view.id).toBe('id-1');
    expect(view.name).toBe('editor');
    expect(view.description).toBe('Content editors');
    expect(view.permissions).toEqual(['user:read', 'user:write']);
    expect(roles.size).toBe(1);

    expect(events.keys()).toEqual([RoleRoutingKeys.Created]);
    const event = events.last();
    expect(event?.eventType).toBe('role.created');
    expect(event?.producer).toBe('role-service');
    expect(event?.actor).toEqual({ userId: 'admin-1', ip: '203.0.113.9' });
    expect(event?.payload).toEqual({
      roleId: 'id-1',
      name: 'editor',
      permissions: ['user:read', 'user:write'],
    });
  });

  it('defaults to an empty description and no permissions', async () => {
    const view = await useCase.execute({
      name: 'viewer',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.description).toBe('');
    expect(view.permissions).toEqual([]);
  });

  it('rejects a duplicate name (case-insensitive)', async () => {
    await useCase.execute({
      name: 'admin',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    await expect(
      useCase.execute({
        name: 'ADMIN',
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(RoleNameAlreadyInUseError);
    expect(roles.size).toBe(1);
  });

  it('validates the name before persisting', async () => {
    await expect(
      useCase.execute({ name: 'x', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(InvalidRoleNameError);
    expect(roles.size).toBe(0);
  });

  it('rejects an unknown permission', async () => {
    await expect(
      useCase.execute({
        name: 'editor',
        permissions: ['user:read', 'user:destroy-everything'],
        actorUserId: null,
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidPermissionError);
    expect(roles.size).toBe(0);
  });

  it('does not fail the write when event publishing throws', async () => {
    events.shouldThrow = true;
    const view = await useCase.execute({
      name: 'editor',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.id).toBe('id-1');
    expect(roles.size).toBe(1);
    expect(logger.warns.length).toBe(1);
  });
});
