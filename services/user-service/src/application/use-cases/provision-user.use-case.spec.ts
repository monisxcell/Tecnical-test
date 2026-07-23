import { UserRoutingKeys } from '../../domain/events/domain-event';
import { CreateUserUseCase } from './create-user.use-case';
import {
  ProvisionAction,
  ProvisionUserUseCase,
} from './provision-user.use-case';
import {
  FakeLogger,
  FixedClock,
  InMemoryUserCache,
  InMemoryUserRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

const USER_ID = 'ce29b1a0-0000-4000-8000-000000000001';

function event(payload: unknown, eventType = 'auth.credential.registered'): string {
  return JSON.stringify({
    eventId: 'evt-1',
    eventType,
    occurredAt: '2026-07-21T10:00:00.000Z',
    producer: 'auth-service',
    version: 1,
    actor: { userId: USER_ID, ip: null },
    payload,
    traceId: 'trace-1',
  });
}

describe('ProvisionUserUseCase', () => {
  let repo: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let createUser: CreateUserUseCase;
  let useCase: ProvisionUserUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    createUser = new CreateUserUseCase(
      repo,
      cache,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
    useCase = new ProvisionUserUseCase(createUser, logger);
  });

  it('creates the profile with the credential id and a name derived from the email local-part', async () => {
    const decision = await useCase.handle(
      event({ userId: USER_ID, email: 'John.Doe@acme.com' }),
    );

    expect(decision.action).toBe(ProvisionAction.Ack);
    const created = await repo.findById(USER_ID);
    expect(created?.email.toString()).toBe('john.doe@acme.com');
    expect(created?.name.toString()).toBe('John.Doe');
    // The provisioning chains into the existing user.registered event.
    expect(events.keys()).toEqual([UserRoutingKeys.Registered]);
  });

  it('is idempotent: a duplicate delivery acks without creating a second profile', async () => {
    await useCase.handle(event({ userId: USER_ID, email: 'a@acme.com' }));
    const decision = await useCase.handle(
      event({ userId: USER_ID, email: 'a@acme.com' }),
    );

    expect(decision).toEqual({
      action: ProvisionAction.Ack,
      reason: 'already provisioned',
    });
    expect(repo.size).toBe(1);
  });

  it('falls back to a deterministic name when the local-part is too short', async () => {
    await useCase.handle(event({ userId: USER_ID, email: 'a@acme.com' }));
    const created = await repo.findById(USER_ID);
    expect(created?.name.toString()).toBe(`user-${USER_ID.slice(0, 8)}`);
  });

  it('dead-letters a malformed (non-JSON) message', async () => {
    const decision = await useCase.handle('{not json');
    expect(decision.action).toBe(ProvisionAction.DeadLetter);
    expect(repo.size).toBe(0);
  });

  it('dead-letters a message missing userId or email', async () => {
    expect((await useCase.handle(event({ email: 'a@acme.com' }))).action).toBe(
      ProvisionAction.DeadLetter,
    );
    expect((await useCase.handle(event({ userId: USER_ID }))).action).toBe(
      ProvisionAction.DeadLetter,
    );
  });

  it('dead-letters a message whose email is invalid (poison, cannot ever succeed)', async () => {
    const decision = await useCase.handle(
      event({ userId: USER_ID, email: 'not-an-email' }),
    );
    expect(decision.action).toBe(ProvisionAction.DeadLetter);
    expect(logger.warns.some((w) => w.message.includes('Dead-lettering'))).toBe(
      true,
    );
  });

  it('acks and ignores an unrelated event type', async () => {
    const decision = await useCase.handle(
      event({ userId: USER_ID, email: 'a@acme.com' }, 'user.updated'),
    );
    expect(decision.action).toBe(ProvisionAction.Ack);
    expect(repo.size).toBe(0);
  });

  it('retries on an unexpected (transient) failure', async () => {
    jest
      .spyOn(createUser, 'execute')
      .mockRejectedValueOnce(new Error('database down'));
    const decision = await useCase.handle(
      event({ userId: USER_ID, email: 'a@acme.com' }),
    );
    expect(decision.action).toBe(ProvisionAction.Retry);
    expect(decision.reason).toBe('database down');
  });
});
