import { EmailAlreadyInUseError, InvalidEmailError, InvalidUserNameError } from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import { CreateUserUseCase } from './create-user.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryUserCache,
  InMemoryUserRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('CreateUserUseCase', () => {
  let repo: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: CreateUserUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new CreateUserUseCase(
      repo,
      cache,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
  });

  it('creates a profile, warms the cache and emits user.registered', async () => {
    const view = await useCase.execute({
      email: 'User@Acme.com',
      name: '  Ada  Lovelace ',
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });

    expect(view.email).toBe('user@acme.com');
    expect(view.name).toBe('Ada Lovelace');
    expect(view.active).toBe(true);
    expect(view.id).toBe('id-1');

    // Cache warmed with the same view.
    expect(cache.store.get('id-1')).toEqual(view);

    // Event emitted with masked email and the envelope contract.
    expect(events.keys()).toEqual([UserRoutingKeys.Registered]);
    const event = events.last();
    expect(event?.eventType).toBe('user.registered');
    expect(event?.producer).toBe('user-service');
    expect(event?.traceId).toBe('trace-1');
    // Actor is the authenticated caller; the target profile is in the payload.
    expect(event?.actor).toEqual({ userId: 'admin-1', ip: '203.0.113.9' });
    expect(event?.payload).toEqual({
      userId: 'id-1',
      email: 'u***@acme.com',
      name: 'Ada Lovelace',
    });
  });

  it('uses a provided id to align with the auth credential subject', async () => {
    const view = await useCase.execute({
      id: 'ce29b1a0-0000-4000-8000-000000000001',
      email: 'a@b.com',
      name: 'Grace H',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.id).toBe('ce29b1a0-0000-4000-8000-000000000001');
  });

  it('rejects a duplicate email', async () => {
    await useCase.execute({ email: 'dup@acme.com', name: 'First One', actorUserId: null, ip: null, traceId: null });
    await expect(
      useCase.execute({ email: 'DUP@acme.com', name: 'Second One', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(EmailAlreadyInUseError);
    expect(repo.size).toBe(1);
  });

  it('validates email and name before persisting', async () => {
    await expect(
      useCase.execute({ email: 'not-an-email', name: 'Ada L', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(InvalidEmailError);
    await expect(
      useCase.execute({ email: 'a@b.com', name: 'a', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(InvalidUserNameError);
    expect(repo.size).toBe(0);
  });

  it('does not fail the write when event publishing throws', async () => {
    events.shouldThrow = true;
    const view = await useCase.execute({
      email: 'a@b.com',
      name: 'Ada L',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.id).toBe('id-1');
    expect(repo.size).toBe(1);
    expect(logger.warns.length).toBe(1);
  });

  it('does not fail the write when cache warming throws', async () => {
    cache.failWrites = true;
    const view = await useCase.execute({
      email: 'a@b.com',
      name: 'Ada L',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.id).toBe('id-1');
    expect(logger.warns.length).toBe(1);
  });
});
