import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { toDocument, toDomain } from './audit.mapper';
import { AuditRecordDocument } from './audit-record.schema';

const RECORDED_AT = new Date('2026-07-22T10:00:00.000Z');

function record(): AuditRecord {
  return AuditRecord.fromEnvelope(
    {
      eventId: 'evt-1',
      eventType: 'role.assigned',
      occurredAt: '2026-07-21T10:15:30.000Z',
      producer: 'role-service',
      version: 2,
      actor: { userId: 'admin-1', ip: '10.0.0.1' },
      payload: { roleId: 'r-1', userId: 'u-9' },
      traceId: 'trace-1',
    },
    RECORDED_AT,
  );
}

describe('audit mapper', () => {
  it('maps a domain record to a document', () => {
    const doc = toDocument(record());
    expect(doc).toEqual({
      eventId: 'evt-1',
      eventType: 'role.assigned',
      occurredAt: new Date('2026-07-21T10:15:30.000Z'),
      recordedAt: RECORDED_AT,
      producer: 'role-service',
      version: 2,
      actorUserId: 'admin-1',
      actorIp: '10.0.0.1',
      payload: { roleId: 'r-1', userId: 'u-9' },
      traceId: 'trace-1',
    });
  });

  it('maps a document back to a domain record', () => {
    const doc: AuditRecordDocument = toDocument(record());
    const back = toDomain(doc);
    expect(back.eventId).toBe('evt-1');
    expect(back.producer).toBe('role-service');
    expect(back.actorUserId).toBe('admin-1');
    expect(back.payload).toEqual({ roleId: 'r-1', userId: 'u-9' });
  });

  it('tolerates a document with nullable fields missing', () => {
    const doc = {
      eventId: 'evt-2',
      eventType: 'auth.login.failed',
      occurredAt: new Date('2026-07-21T00:00:00.000Z'),
      recordedAt: RECORDED_AT,
      producer: 'auth-service',
      version: 1,
    } as AuditRecordDocument;
    const back = toDomain(doc);
    expect(back.actorUserId).toBeNull();
    expect(back.actorIp).toBeNull();
    expect(back.payload).toEqual({});
    expect(back.traceId).toBeNull();
  });
});
