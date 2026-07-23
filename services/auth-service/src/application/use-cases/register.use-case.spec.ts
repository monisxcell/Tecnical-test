import {
  InvalidEmailError,
  WeakPasswordError,
} from '../../domain/errors/domain-error';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { RegisterUseCase } from './register.use-case';
import {
  FakeLogger,
  FakePasswordHasher,
  FixedClock,
  InMemoryCredentialRepository,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('RegisterUseCase', () => {
  let repo: InMemoryCredentialRepository;
  let hasher: FakePasswordHasher;
  let events: RecordingEventPublisher;
  let logger: FakeLogger;
  let useCase: RegisterUseCase;

  beforeEach(() => {
    repo = new InMemoryCredentialRepository();
    hasher = new FakePasswordHasher();
    events = new RecordingEventPublisher();
    logger = new FakeLogger();
    useCase = new RegisterUseCase(
      repo,
      hasher,
      events,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
  });

  it('registers a new credential and stores a hash (never plaintext)', async () => {
    const result = await useCase.execute({
      email: 'User@Acme.com',
      password: 'secret123',
      ip: null,
      traceId: null,
    });

    expect(result).toEqual({ status: 'accepted' });
    const stored = await repo.findById('id-1');
    expect(stored?.email.toString()).toBe('user@acme.com');
    // Only the hash is persisted (the fake hasher prefixes 'hashed:').
    expect(stored?.passwordHash).toBe('hashed:secret123');
  });

  it('publishes auth.credential.registered with the credential id as sub and the email', async () => {
    await useCase.execute({
      email: 'User@Acme.com',
      password: 'secret123',
      ip: '203.0.113.10',
      traceId: 'trace-1',
    });

    expect(events.keys()).toEqual([AuthRoutingKeys.CredentialRegistered]);
    const event = events.published[0].event;
    expect(event.eventType).toBe('auth.credential.registered');
    expect(event.producer).toBe('auth-service');
    // The provisioning payload aligns the profile id with the JWT subject.
    const stored = await repo.findById('id-1');
    expect(event.payload).toEqual({ userId: stored?.id, email: 'user@acme.com' });
    expect(event.actor).toEqual({ userId: stored?.id, ip: '203.0.113.10' });
    expect(event.traceId).toBe('trace-1');
  });

  it('does not reveal duplicates: uniform response, no duplicate row, no event', async () => {
    await useCase.execute({
      email: 'dup@acme.com',
      password: 'secret123',
      ip: null,
      traceId: null,
    });

    const result = await useCase.execute({
      email: 'DUP@acme.com',
      password: 'secret123',
      ip: null,
      traceId: null,
    });

    // Same response shape as a genuine registration (anti-enumeration).
    expect(result).toEqual({ status: 'accepted' });
    expect(repo.size).toBe(1);
    // Timing-equalizing dummy verify ran on the duplicate path.
    expect(hasher.dummyVerifyCalls).toBe(1);
    expect(logger.warns.length).toBe(1);
    // Only the first (genuine) registration emits a provisioning event.
    expect(events.keys()).toEqual([AuthRoutingKeys.CredentialRegistered]);
  });

  it('still registers when the event broker is down (provisioning off critical path)', async () => {
    events.shouldThrow = true;
    const result = await useCase.execute({
      email: 'a@acme.com',
      password: 'secret123',
      ip: null,
      traceId: null,
    });
    expect(result).toEqual({ status: 'accepted' });
    expect(repo.size).toBe(1);
    expect(logger.warns.length).toBe(1);
  });

  it('rejects an invalid email before touching the repository', async () => {
    await expect(
      useCase.execute({
        email: 'not-an-email',
        password: 'secret123',
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidEmailError);
    expect(repo.size).toBe(0);
  });

  it('enforces the password policy', async () => {
    await expect(
      useCase.execute({
        email: 'a@acme.com',
        password: 'short',
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(WeakPasswordError);
  });
});
