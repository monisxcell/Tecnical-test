import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { MongooseAuditRepository } from './mongoose-audit.repository';
import { toDocument } from './audit.mapper';

function record(eventId = 'evt-1'): AuditRecord {
  return AuditRecord.fromEnvelope(
    {
      eventId,
      eventType: 'user.registered',
      occurredAt: '2026-07-21T10:15:30.000Z',
      producer: 'user-service',
      version: 1,
      actor: { userId: 'u-9', ip: null },
      payload: { userId: 'u-9' },
      traceId: null,
    },
    new Date('2026-07-22T10:00:00.000Z'),
  );
}

/** Builds a thenable query chain (find/findOne/countDocuments). */
function query(result: unknown) {
  const chain: any = {};
  chain.sort = jest.fn(() => chain);
  chain.skip = jest.fn(() => chain);
  chain.limit = jest.fn(() => chain);
  chain.lean = jest.fn(() => chain);
  chain.exec = jest.fn(async () => result);
  return chain;
}

describe('MongooseAuditRepository', () => {
  it('inserts a new record (not deduplicated)', async () => {
    const model: any = { create: jest.fn().mockResolvedValue({}) };
    const repo = new MongooseAuditRepository(model);
    const result = await repo.save(record());
    expect(result).toEqual({ deduplicated: false });
    expect(model.create).toHaveBeenCalledWith(toDocument(record()));
  });

  it('deduplicates on a duplicate-key error (idempotency)', async () => {
    const dupErr = Object.assign(new Error('E11000'), { code: 11000 });
    const model: any = { create: jest.fn().mockRejectedValue(dupErr) };
    const repo = new MongooseAuditRepository(model);
    const result = await repo.save(record());
    expect(result).toEqual({ deduplicated: true });
  });

  it('rethrows a non-duplicate persistence error (so the consumer can retry)', async () => {
    const model: any = {
      create: jest.fn().mockRejectedValue(new Error('connection reset')),
    };
    const repo = new MongooseAuditRepository(model);
    await expect(repo.save(record())).rejects.toThrow('connection reset');
  });

  it('finds a record by eventId', async () => {
    const doc = toDocument(record('found'));
    const model: any = { findOne: jest.fn(() => query(doc)) };
    const repo = new MongooseAuditRepository(model);
    const found = await repo.findByEventId('found');
    expect(model.findOne).toHaveBeenCalledWith({ eventId: 'found' });
    expect(found?.eventId).toBe('found');
  });

  it('returns null when the eventId is absent', async () => {
    const model: any = { findOne: jest.fn(() => query(null)) };
    const repo = new MongooseAuditRepository(model);
    expect(await repo.findByEventId('missing')).toBeNull();
  });

  it('lists with filters translated to a mongo query and returns total', async () => {
    const docs = [toDocument(record('a')), toDocument(record('b'))];
    const findChain = query(docs);
    const countChain = { exec: jest.fn(async () => 2) };
    const model: any = {
      find: jest.fn(() => findChain),
      countDocuments: jest.fn(() => countChain),
    };
    const repo = new MongooseAuditRepository(model);

    const page = await repo.list({
      offset: 0,
      limit: 10,
      filter: {
        eventType: 'user.registered',
        producer: 'user-service',
        actorUserId: 'u-9',
        from: new Date('2026-07-01T00:00:00.000Z'),
        to: new Date('2026-07-31T00:00:00.000Z'),
      },
    });

    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(2);
    const mongoFilter = model.find.mock.calls[0][0];
    expect(mongoFilter.eventType).toBe('user.registered');
    expect(mongoFilter.producer).toBe('user-service');
    expect(mongoFilter.actorUserId).toBe('u-9');
    expect(mongoFilter.occurredAt.$gte).toBeInstanceOf(Date);
    expect(mongoFilter.occurredAt.$lte).toBeInstanceOf(Date);
    expect(findChain.sort).toHaveBeenCalledWith({ recordedAt: -1 });
    expect(findChain.skip).toHaveBeenCalledWith(0);
    expect(findChain.limit).toHaveBeenCalledWith(10);
  });

  it('builds an empty filter when no criteria are given', async () => {
    const findChain = query([]);
    const model: any = {
      find: jest.fn(() => findChain),
      countDocuments: jest.fn(() => ({ exec: jest.fn(async () => 0) })),
    };
    const repo = new MongooseAuditRepository(model);
    await repo.list({ offset: 0, limit: 5, filter: {} });
    expect(model.find.mock.calls[0][0]).toEqual({});
  });

  it('applies only a lower date bound when `to` is omitted', async () => {
    const findChain = query([]);
    const model: any = {
      find: jest.fn(() => findChain),
      countDocuments: jest.fn(() => ({ exec: jest.fn(async () => 0) })),
    };
    const repo = new MongooseAuditRepository(model);
    await repo.list({
      offset: 0,
      limit: 5,
      filter: { from: new Date('2026-07-01T00:00:00.000Z') },
    });
    const mongoFilter = model.find.mock.calls[0][0];
    expect(mongoFilter.occurredAt.$gte).toBeInstanceOf(Date);
    expect(mongoFilter.occurredAt.$lte).toBeUndefined();
  });
});
