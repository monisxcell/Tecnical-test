import { Credential } from '../../domain/entities/credential.entity';
import { InvalidCredentialsError } from '../../domain/errors/domain-error';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { Email } from '../../domain/value-objects/email.vo';
import { AuthConfig } from '../ports/auth-config.port';
import { LoginUseCase } from './login.use-case';
import {
  FakeLogger,
  FakePasswordHasher,
  FakeTokenSigner,
  FixedClock,
  InMemoryCredentialRepository,
  InMemoryRefreshStore,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('LoginUseCase', () => {
  const config: AuthConfig = {
    accessTtlSeconds: 3600,
    refreshTtlSeconds: 604800,
  };
  let repo: InMemoryCredentialRepository;
  let hasher: FakePasswordHasher;
  let signer: FakeTokenSigner;
  let refreshStore: InMemoryRefreshStore;
  let events: RecordingEventPublisher;
  let clock: FixedClock;
  let useCase: LoginUseCase;

  beforeEach(async () => {
    repo = new InMemoryCredentialRepository();
    hasher = new FakePasswordHasher();
    clock = new FixedClock(new Date('2026-07-21T10:00:00Z'));
    signer = new FakeTokenSigner(() => clock.now());
    refreshStore = new InMemoryRefreshStore();
    events = new RecordingEventPublisher();
    useCase = new LoginUseCase(
      repo,
      hasher,
      signer,
      refreshStore,
      events,
      new SequentialIdGenerator(),
      clock,
      config,
      new FakeLogger(),
    );

    await repo.save(
      Credential.register({
        id: 'user-1',
        email: Email.create('user@acme.com'),
        passwordHash: await hasher.hash('secret123'),
        now: clock.now(),
      }),
    );
  });

  it('issues an access + refresh pair and stores the refresh jti on success', async () => {
    const pair = await useCase.execute({
      email: 'user@acme.com',
      password: 'secret123',
      ip: '203.0.113.10',
      traceId: 'trace-1',
    });

    expect(pair.tokenType).toBe('Bearer');
    expect(pair.expiresIn).toBe(3600);
    expect(pair.accessToken).toBeDefined();
    expect(pair.refreshToken).toBeDefined();
    // refresh jti persisted
    expect(refreshStore.items.size).toBe(1);
  });

  it('emits auth.login.succeeded with masked email and no secrets', async () => {
    await useCase.execute({
      email: 'user@acme.com',
      password: 'secret123',
      ip: '203.0.113.10',
      traceId: 'trace-1',
    });

    expect(events.keys()).toContain(AuthRoutingKeys.LoginSucceeded);
    const event = events.published[0].event;
    expect(event.payload).toEqual({ userId: 'user-1', email: 'u***@acme.com' });
    expect(event.actor).toEqual({ userId: 'user-1', ip: '203.0.113.10' });
    expect(event.traceId).toBe('trace-1');
    expect(JSON.stringify(event)).not.toContain('secret123');
  });

  it('rejects an unknown email and emits auth.login.failed(unknown_email)', async () => {
    await expect(
      useCase.execute({
        email: 'nobody@acme.com',
        password: 'secret123',
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    const failed = events.published.find(
      (p) => p.routingKey === AuthRoutingKeys.LoginFailed,
    );
    expect(failed?.event.payload).toEqual({
      email: 'n***@acme.com',
      reason: 'unknown_email',
    });
    expect(refreshStore.items.size).toBe(0);
    // Dummy verify equalizes timing against the wrong-password path.
    expect(hasher.dummyVerifyCalls).toBe(1);
  });

  it('rejects a wrong password and emits auth.login.failed(bad_password)', async () => {
    await expect(
      useCase.execute({
        email: 'user@acme.com',
        password: 'wrong-password',
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    const failed = events.published.find(
      (p) => p.routingKey === AuthRoutingKeys.LoginFailed,
    );
    expect(failed?.event.payload).toMatchObject({ reason: 'bad_password' });
  });

  it('still authenticates when the event broker is down (auditing off critical path)', async () => {
    events.shouldThrow = true;
    await expect(
      useCase.execute({
        email: 'user@acme.com',
        password: 'secret123',
        ip: null,
        traceId: null,
      }),
    ).resolves.toBeDefined();
  });
});
