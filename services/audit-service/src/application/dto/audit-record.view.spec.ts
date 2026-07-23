import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { maskIp, toAuditRecordView } from './audit-record.view';

describe('maskIp', () => {
  it('keeps the first two octets of an IPv4 address', () => {
    expect(maskIp('203.0.113.10')).toBe('203.0.*.*');
  });

  it('keeps the first two hextets of an IPv6 address', () => {
    expect(maskIp('2001:db8:85a3:0:0:8a2e:370:7334')).toBe('2001:db8::*');
  });

  it('masks an abbreviated IPv6 address without producing triple colons', () => {
    expect(maskIp('fe80::1')).toBe('fe80::*');
  });

  it('passes through null and unrecognized formats', () => {
    expect(maskIp(null)).toBeNull();
    expect(maskIp('not-an-ip')).toBe('not-an-ip');
    expect(maskIp('10.0.0')).toBe('10.0.0');
    expect(maskIp('fe80:1')).toBe('fe80:1');
  });
});

describe('toAuditRecordView', () => {
  it('serializes a record and masks the actor IP', () => {
    const record = AuditRecord.fromEnvelope(
      {
        eventId: 'evt-1',
        eventType: 'user.registered',
        occurredAt: '2026-07-21T10:15:30.000Z',
        producer: 'user-service',
        version: 1,
        actor: { userId: 'u-9', ip: '203.0.113.10' },
        payload: { userId: 'u-9' },
        traceId: 'trace-1',
      },
      new Date('2026-07-22T10:00:00.000Z'),
    );
    const view = toAuditRecordView(record);
    expect(view).toEqual({
      eventId: 'evt-1',
      eventType: 'user.registered',
      occurredAt: '2026-07-21T10:15:30.000Z',
      recordedAt: '2026-07-22T10:00:00.000Z',
      producer: 'user-service',
      version: 1,
      actor: { userId: 'u-9', ip: '203.0.*.*' },
      payload: { userId: 'u-9' },
      traceId: 'trace-1',
    });
  });
});
