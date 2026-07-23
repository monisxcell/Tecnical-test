import { MalformedEventError } from '../../domain/errors/domain-error';
import { IngestEventUseCase } from './ingest-event.use-case';
import {
  envelope,
  FakeLogger,
  FixedClock,
  InMemoryAuditRepository,
} from './__testing__/fakes';

describe('IngestEventUseCase', () => {
  let repo: InMemoryAuditRepository;
  let logger: FakeLogger;
  let useCase: IngestEventUseCase;

  beforeEach(() => {
    repo = new InMemoryAuditRepository();
    logger = new FakeLogger();
    useCase = new IngestEventUseCase(
      repo,
      new FixedClock(new Date('2026-07-22T10:00:00.000Z')),
      logger,
    );
  });

  it('normalizes and stores a new event, stamping recordedAt from the clock', async () => {
    const result = await useCase.execute(envelope());
    expect(result).toMatchObject({
      eventId: 'evt-1',
      eventType: 'user.registered',
      stored: true,
      deduplicated: false,
    });
    expect(repo.size).toBe(1);
    const stored = await repo.findByEventId('evt-1');
    expect(stored?.recordedAt.toISOString()).toBe('2026-07-22T10:00:00.000Z');
    expect(logger.infos.some((l) => l.message.includes('stored'))).toBe(true);
  });

  it('is idempotent: a duplicate eventId is deduplicated, not stored twice', async () => {
    await useCase.execute(envelope());
    const second = await useCase.execute(envelope({ payload: { changed: true } }));
    expect(second.deduplicated).toBe(true);
    expect(second.stored).toBe(false);
    expect(repo.size).toBe(1);
    expect(logger.infos.some((l) => l.message.includes('Duplicate'))).toBe(true);
  });

  it('throws MalformedEventError for an invalid envelope (permanent failure)', async () => {
    await expect(useCase.execute({ eventType: 'x' })).rejects.toBeInstanceOf(
      MalformedEventError,
    );
    expect(repo.size).toBe(0);
  });

  it('propagates a transient persistence error to the caller', async () => {
    repo.failNextSaves = 1;
    await expect(useCase.execute(envelope())).rejects.toThrow(
      'mongo unavailable',
    );
  });

  it('redacts sensitive keys in the payload before persisting', async () => {
    await useCase.execute(
      envelope({
        payload: { userId: 'u1', password: 'hunter2', nested: { token: 'abc' } },
      }),
    );
    const stored = await repo.findByEventId('evt-1');
    expect(stored?.payload).toEqual({
      userId: 'u1',
      password: '[REDACTED]',
      nested: { token: '[REDACTED]' },
    });
  });

  it('honors a configured max payload depth', async () => {
    const shallow = new IngestEventUseCase(
      repo,
      new FixedClock(new Date('2026-07-22T10:00:00.000Z')),
      logger,
      1,
    );
    await shallow.execute(envelope({ payload: { a: { b: 'deep' } } }));
    const stored = await repo.findByEventId('evt-1');
    expect(stored?.payload).toEqual({ a: '[TRUNCATED]' });
  });
});
