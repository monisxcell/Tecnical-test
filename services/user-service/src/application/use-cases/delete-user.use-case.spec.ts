import { User } from '../../domain/entities/user.entity';
import {
  UserAlreadyInactiveError,
  UserNotFoundError,
} from '../../domain/errors/domain-error';
import { UserRoutingKeys } from '../../domain/events/domain-event';
import { UserDeletedPayload } from '../../domain/events/user-events';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { DeleteUserUseCase } from './delete-user.use-case';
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

describe('DeleteUserUseCase', () => {
  let repo: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: DeleteUserUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new DeleteUserUseCase(
      repo,
      cache,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-23T00:00:00Z')),
      logger,
    );
  });

  it('deactivates the profile, invalidates the cache and emits user.deleted', async () => {
    seedUser(repo);
    const result = await useCase.execute({
      id: 'u-1',
      actorUserId: null,
      ip: '203.0.113.2',
      traceId: 'trace-3',
    });
    expect(result).toEqual({ status: 'deleted' });

    const stored = await repo.findById('u-1');
    expect(stored?.active).toBe(false);

    expect(cache.invalidateCalls).toEqual(['u-1']);
    expect(events.keys()).toEqual([UserRoutingKeys.Deleted]);
    const payload = events.last()?.payload as UserDeletedPayload;
    expect(payload).toEqual({ userId: 'u-1', email: 'a***@b.com' });
  });

  it('throws when the user does not exist', async () => {
    await expect(
      useCase.execute({ id: 'missing', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it('rejects deleting an already-inactive profile', async () => {
    const user = seedUser(repo);
    user.deactivate(new Date('2026-07-22T00:00:00Z'));
    await expect(
      useCase.execute({ id: 'u-1', actorUserId: null, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(UserAlreadyInactiveError);
  });

  it('does not fail the deletion when publishing throws', async () => {
    seedUser(repo);
    events.shouldThrow = true;
    const result = await useCase.execute({ id: 'u-1', actorUserId: null, ip: null, traceId: null });
    expect(result).toEqual({ status: 'deleted' });
    expect(logger.warns.length).toBeGreaterThanOrEqual(1);
  });
});
