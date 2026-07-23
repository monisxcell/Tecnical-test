import {
  ConsumeAction,
  ConsumeMessageUseCase,
} from './consume-message.use-case';
import { IngestEventUseCase } from './ingest-event.use-case';
import {
  envelope,
  FakeLogger,
  FixedClock,
  InMemoryAuditRepository,
} from './__testing__/fakes';

const MAX_RETRIES = 3;
const MAX_MESSAGE_BYTES = 1024;

function build() {
  const repo = new InMemoryAuditRepository();
  const logger = new FakeLogger();
  const ingest = new IngestEventUseCase(
    repo,
    new FixedClock(new Date('2026-07-22T10:00:00.000Z')),
    logger,
  );
  const consume = new ConsumeMessageUseCase(
    ingest,
    logger,
    MAX_RETRIES,
    MAX_MESSAGE_BYTES,
  );
  return { repo, logger, consume };
}

describe('ConsumeMessageUseCase', () => {
  it('acks a valid message after storing it', async () => {
    const { consume, repo } = build();
    const decision = await consume.handle(JSON.stringify(envelope()), 0);
    expect(decision.action).toBe(ConsumeAction.Ack);
    expect(repo.size).toBe(1);
  });

  it('acks a duplicate (idempotent consume) without a second store', async () => {
    const { consume, repo } = build();
    await consume.handle(JSON.stringify(envelope()), 0);
    const decision = await consume.handle(JSON.stringify(envelope()), 0);
    expect(decision.action).toBe(ConsumeAction.Ack);
    expect(repo.size).toBe(1);
  });

  it('dead-letters an oversized message before parsing (DoS guard)', async () => {
    const { consume, repo } = build();
    const huge = JSON.stringify({ blob: 'x'.repeat(MAX_MESSAGE_BYTES + 1) });
    const decision = await consume.handle(huge, 0);
    expect(decision.action).toBe(ConsumeAction.DeadLetter);
    expect(decision.reason).toContain('exceeds');
    expect(repo.size).toBe(0);
  });

  it('dead-letters an unparseable body (poison message)', async () => {
    const { consume, logger } = build();
    const decision = await consume.handle('{not-json', 0);
    expect(decision.action).toBe(ConsumeAction.DeadLetter);
    expect(decision.reason).toContain('unparseable');
    expect(logger.errors.length).toBeGreaterThan(0);
  });

  it('dead-letters a malformed envelope (permanent, not retried)', async () => {
    const { consume } = build();
    const decision = await consume.handle(
      JSON.stringify({ eventType: 'x' }),
      0,
    );
    expect(decision.action).toBe(ConsumeAction.DeadLetter);
    expect(decision.reason).toContain('Malformed');
  });

  it('retries on a transient failure while attempts remain', async () => {
    const { consume, repo } = build();
    repo.failNextSaves = 1;
    const decision = await consume.handle(JSON.stringify(envelope()), 0);
    expect(decision.action).toBe(ConsumeAction.Retry);
    expect(decision.retryCount).toBe(1);
  });

  it('dead-letters once retries are exhausted', async () => {
    const { consume, repo } = build();
    repo.failNextSaves = 1;
    const decision = await consume.handle(
      JSON.stringify(envelope()),
      MAX_RETRIES,
    );
    expect(decision.action).toBe(ConsumeAction.DeadLetter);
    expect(decision.reason).toContain('retries exhausted');
  });
});
