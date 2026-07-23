import {
  InvalidEmailError,
  WeakPasswordError,
} from '../../domain/errors/domain-error';
import { RegisterUseCase } from './register.use-case';
import {
  FakeLogger,
  FakePasswordHasher,
  FixedClock,
  InMemoryCredentialRepository,
  SequentialIdGenerator,
} from './__testing__/fakes';

describe('RegisterUseCase', () => {
  let repo: InMemoryCredentialRepository;
  let hasher: FakePasswordHasher;
  let logger: FakeLogger;
  let useCase: RegisterUseCase;

  beforeEach(() => {
    repo = new InMemoryCredentialRepository();
    hasher = new FakePasswordHasher();
    logger = new FakeLogger();
    useCase = new RegisterUseCase(
      repo,
      hasher,
      new SequentialIdGenerator(),
      new FixedClock(new Date('2026-07-21T10:00:00Z')),
      logger,
    );
  });

  it('registers a new credential and stores a hash (never plaintext)', async () => {
    const result = await useCase.execute({
      email: 'User@Acme.com',
      password: 'secret123',
    });

    expect(result).toEqual({ status: 'accepted' });
    const stored = await repo.findById('id-1');
    expect(stored?.email.toString()).toBe('user@acme.com');
    // Only the hash is persisted (the fake hasher prefixes 'hashed:').
    expect(stored?.passwordHash).toBe('hashed:secret123');
  });

  it('does not reveal duplicates: uniform response, no duplicate row, dummy verify', async () => {
    await useCase.execute({ email: 'dup@acme.com', password: 'secret123' });

    const result = await useCase.execute({
      email: 'DUP@acme.com',
      password: 'secret123',
    });

    // Same response shape as a genuine registration (anti-enumeration).
    expect(result).toEqual({ status: 'accepted' });
    expect(repo.size).toBe(1);
    // Timing-equalizing dummy verify ran on the duplicate path.
    expect(hasher.dummyVerifyCalls).toBe(1);
    expect(logger.warns.length).toBe(1);
  });

  it('rejects an invalid email before touching the repository', async () => {
    await expect(
      useCase.execute({ email: 'not-an-email', password: 'secret123' }),
    ).rejects.toBeInstanceOf(InvalidEmailError);
    expect(repo.size).toBe(0);
  });

  it('enforces the password policy', async () => {
    await expect(
      useCase.execute({ email: 'a@acme.com', password: 'short' }),
    ).rejects.toBeInstanceOf(WeakPasswordError);
  });
});
