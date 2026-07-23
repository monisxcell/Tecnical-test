import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { ListAuditRecordsUseCase } from './list-audit-records.use-case';
import { InMemoryAuditRepository } from './__testing__/fakes';

function record(overrides: Record<string, unknown> = {}): AuditRecord {
  return AuditRecord.fromEnvelope(
    {
      eventId: `evt-${Math.random()}`,
      eventType: 'user.registered',
      occurredAt: '2026-07-21T10:00:00.000Z',
      producer: 'user-service',
      version: 1,
      actor: { userId: 'user-1', ip: null },
      payload: {},
      traceId: null,
      ...overrides,
    },
    new Date('2026-07-22T10:00:00.000Z'),
  );
}

describe('ListAuditRecordsUseCase', () => {
  let repo: InMemoryAuditRepository;
  let useCase: ListAuditRecordsUseCase;

  beforeEach(() => {
    repo = new InMemoryAuditRepository();
    useCase = new ListAuditRecordsUseCase(repo);
  });

  it('applies defaults when no pagination is given', async () => {
    for (let i = 0; i < 5; i += 1) {
      repo.seed(record({ eventId: `e-${i}` }));
    }
    const result = await useCase.execute({});
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListAuditRecordsUseCase.DEFAULT_PAGE_SIZE);
    expect(result.total).toBe(5);
    expect(result.items).toHaveLength(5);
    // serialized view shape
    expect(result.items[0]).toHaveProperty('actor.userId');
    expect(typeof result.items[0].occurredAt).toBe('string');
  });

  it('paginates and clamps bounds', async () => {
    for (let i = 0; i < 25; i += 1) {
      repo.seed(record({ eventId: `e-${i}` }));
    }
    const page2 = await useCase.execute({ page: 2, pageSize: 10 });
    expect(page2.items).toHaveLength(10);
    expect(page2.total).toBe(25);

    const clamped = await useCase.execute({ page: -3, pageSize: 9999 });
    expect(clamped.page).toBe(1);
    expect(clamped.pageSize).toBe(ListAuditRecordsUseCase.MAX_PAGE_SIZE);
  });

  it('filters by eventType and producer', async () => {
    repo.seed(record({ eventId: 'a', eventType: 'auth.login.succeeded', producer: 'auth-service' }));
    repo.seed(record({ eventId: 'b', eventType: 'user.registered', producer: 'user-service' }));
    const byType = await useCase.execute({ eventType: 'auth.login.succeeded' });
    expect(byType.total).toBe(1);
    expect(byType.items[0].producer).toBe('auth-service');

    const byProducer = await useCase.execute({ producer: 'user-service' });
    expect(byProducer.total).toBe(1);
  });

  it('filters by actorUserId', async () => {
    repo.seed(record({ eventId: 'a', actor: { userId: 'u-1', ip: null } }));
    repo.seed(record({ eventId: 'b', actor: { userId: 'u-2', ip: null } }));
    const result = await useCase.execute({ actorUserId: 'u-2' });
    expect(result.total).toBe(1);
    expect(result.items[0].actor.userId).toBe('u-2');
  });

  it('filters by an occurredAt date range', async () => {
    repo.seed(record({ eventId: 'old', occurredAt: '2026-07-01T00:00:00.000Z' }));
    repo.seed(record({ eventId: 'new', occurredAt: '2026-07-20T00:00:00.000Z' }));
    const result = await useCase.execute({
      from: new Date('2026-07-15T00:00:00.000Z'),
      to: new Date('2026-07-25T00:00:00.000Z'),
    });
    expect(result.total).toBe(1);
    expect(result.items[0].eventId).toBe('new');
  });

  it('ignores blank string filters and invalid dates', async () => {
    repo.seed(record({ eventId: 'a' }));
    const result = await useCase.execute({
      eventType: '   ',
      producer: '',
      from: new Date('invalid'),
    });
    expect(result.total).toBe(1);
  });
});
