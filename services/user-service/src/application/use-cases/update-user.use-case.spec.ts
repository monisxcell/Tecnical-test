import { User } from '../../domain/entities/user.entity';
import {
  InvalidUserNameError,
  UserNotFoundError,
} from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import { UserUpdatedPayload } from '../../domain/events/user-events';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { UpdateUserUseCase } from './update-user.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryUserCache,
  InMemoryUserRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

function seedUser(repo: InMemoryUserRepository): User {
  const user = User.register({
    id: 'u-1',
    email: Email.create('a@b.com'),
    name: UserName.create('Ada Lovelace'),
    now: new Date('2026-07-21T10:00:00Z'),
  });
  repo.seed(user);
  return user;
}

describe('UpdateUserUseCase', () => {
  let repo: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: UpdateUserUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new UpdateUserUseCase(
      repo,
      cache,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-22T00:00:00Z')),
      logger,
    );
  });

  it('updates the name, invalidates the cache and emits user.updated', async () => {
    seedUser(repo);
    const view = await useCase.execute({
      id: 'u-1',
      name: 'Ada L',
      actorUserId: null,
      ip: '203.0.113.1',
      traceId: 'trace-9',
    });
    expect(view.name).toBe('Ada L');
    expect(cache.invalidateCalls).toEqual(['u-1']);
    expect(events.keys()).toEqual([UserRoutingKeys.Updated]);
    const payload = events.last()?.payload as UserUpdatedPayload;
    expect(payload.changed).toEqual(['name']);
    expect(payload.email).toBe('a***@b.com');
  });

  it('updates the active flag', async () => {
    seedUser(repo);
    const view = await useCase.execute({
      id: 'u-1',
      active: false,
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.active).toBe(false);
    const payload = events.last()?.payload as UserUpdatedPayload;
    expect(payload.changed).toEqual(['active']);
  });

  it('is a no-op when nothing changes: no save, no event, no invalidation', async () => {
    seedUser(repo);
    const saveSpy = jest.spyOn(repo, 'save');
    const view = await useCase.execute({
      id: 'u-1',
      name: 'Ada Lovelace',
      active: true,
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.name).toBe('Ada Lovelace');
    expect(saveSpy).not.toHaveBeenCalled();
    expect(events.published).toHaveLength(0);
    expect(cache.invalidateCalls).toHaveLength(0);
  });

  it('throws when the user does not exist', async () => {
    await expect(
      useCase.execute({ id: 'missing', name: 'X Y', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it('validates the new name', async () => {
    seedUser(repo);
    await expect(
      useCase.execute({ id: 'u-1', name: 'a', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(InvalidUserNameError);
  });

  it('does not fail the update when publishing throws', async () => {
    seedUser(repo);
    events.shouldThrow = true;
    const view = await useCase.execute({
      id: 'u-1',
      name: 'Ada L',
      actorUserId: null,
      ip: null,
      traceId: null,
    });
    expect(view.name).toBe('Ada L');
    expect(logger.warns.length).toBeGreaterThanOrEqual(1);
  });
});
