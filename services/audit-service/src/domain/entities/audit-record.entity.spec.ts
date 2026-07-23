import { AuditRecord } from './audit-record.entity';
import { MalformedEventError } from '../errors/domain-error';

const RECORDED_AT = new Date('2026-07-22T10:00:00.000Z');

function validEnvelope(overrides: Record<string, unknown> = {}) {
  return {
    eventId: 'evt-1',
    eventType: 'user.registered',
    occurredAt: '2026-07-21T10:15:30.000Z',
    producer: 'user-service',
    version: 1,
    actor: { userId: 'user-9', ip: '203.0.113.10' },
    payload: { userId: 'user-9', email: 'masked' },
    traceId: 'trace-abc',
    ...overrides,
  };
}

describe('AuditRecord.fromEnvelope', () => {
  it('normalizes a well-formed envelope into a record', () => {
    const record = AuditRecord.fromEnvelope(validEnvelope(), RECORDED_AT);
    expect(record.eventId).toBe('evt-1');
    expect(record.eventType).toBe('user.registered');
    expect(record.producer).toBe('user-service');
    expect(record.version).toBe(1);
    expect(record.occurredAt.toISOString()).toBe('2026-07-21T10:15:30.000Z');
    expect(record.recordedAt).toBe(RECORDED_AT);
    expect(record.actorUserId).toBe('user-9');
    expect(record.actorIp).toBe('203.0.113.10');
    expect(record.payload).toEqual({ userId: 'user-9', email: 'masked' });
    expect(record.traceId).toBe('trace-abc');
  });

  it('defaults version to 1 when omitted', () => {
    const record = AuditRecord.fromEnvelope(
      validEnvelope({ version: undefined }),
      RECORDED_AT,
    );
    expect(record.version).toBe(1);
  });

  it('defaults a missing actor to nulls', () => {
    const record = AuditRecord.fromEnvelope(
      validEnvelope({ actor: undefined }),
      RECORDED_AT,
    );
    expect(record.actorUserId).toBeNull();
    expect(record.actorIp).toBeNull();
  });

  it('defaults a missing payload to an empty object', () => {
    const record = AuditRecord.fromEnvelope(
      validEnvelope({ payload: undefined }),
      RECORDED_AT,
    );
    expect(record.payload).toEqual({});
  });

  it('treats an empty traceId as null', () => {
    const record = AuditRecord.fromEnvelope(
      validEnvelope({ traceId: '' }),
      RECORDED_AT,
    );
    expect(record.traceId).toBeNull();
  });

  it.each([null, undefined, 42, 'string'])(
    'rejects a non-object envelope (%p)',
    (raw) => {
      expect(() => AuditRecord.fromEnvelope(raw, RECORDED_AT)).toThrow(
        MalformedEventError,
      );
    },
  );

  it.each(['eventId', 'eventType', 'producer'])(
    'rejects a missing required string field (%s)',
    (field) => {
      expect(() =>
        AuditRecord.fromEnvelope(
          validEnvelope({ [field]: undefined }),
          RECORDED_AT,
        ),
      ).toThrow(MalformedEventError);
    },
  );

  it('rejects a blank required field', () => {
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ eventId: '   ' }), RECORDED_AT),
    ).toThrow(MalformedEventError);
  });

  it('rejects a missing occurredAt', () => {
    expect(() =>
      AuditRecord.fromEnvelope(
        validEnvelope({ occurredAt: undefined }),
        RECORDED_AT,
      ),
    ).toThrow(MalformedEventError);
  });

  it('rejects an invalid occurredAt', () => {
    expect(() =>
      AuditRecord.fromEnvelope(
        validEnvelope({ occurredAt: 'not-a-date' }),
        RECORDED_AT,
      ),
    ).toThrow(MalformedEventError);
  });

  it('rejects a non-positive / non-integer version', () => {
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ version: 0 }), RECORDED_AT),
    ).toThrow(MalformedEventError);
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ version: 1.5 }), RECORDED_AT),
    ).toThrow(MalformedEventError);
  });

  it('rejects a non-object actor', () => {
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ actor: 'x' }), RECORDED_AT),
    ).toThrow(MalformedEventError);
  });

  it('rejects an array or scalar payload', () => {
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ payload: [1, 2] }), RECORDED_AT),
    ).toThrow(MalformedEventError);
    expect(() =>
      AuditRecord.fromEnvelope(validEnvelope({ payload: 5 }), RECORDED_AT),
    ).toThrow(MalformedEventError);
  });

  it('rehydrate + toPrimitives round-trips the props (deep-copied payload)', () => {
    const props = AuditRecord.fromEnvelope(validEnvelope(), RECORDED_AT).toPrimitives();
    const record = AuditRecord.rehydrate(props);
    const out = record.toPrimitives();
    expect(out.eventId).toBe('evt-1');
    expect(out.payload).toEqual(props.payload);
    expect(out.payload).not.toBe(record.payload);
  });
});
