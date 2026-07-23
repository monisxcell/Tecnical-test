import { AuditRecord } from '../../domain/entities/audit-record.entity';

/**
 * Read model returned by the query API. Decouples the transport shape from the
 * domain entity and serializes timestamps as ISO-8601 strings.
 */
export interface AuditRecordView {
  eventId: string;
  eventType: string;
  occurredAt: string;
  recordedAt: string;
  producer: string;
  version: number;
  actor: {
    userId: string | null;
    ip: string | null;
  };
  payload: Record<string, unknown>;
  traceId: string | null;
}

export function toAuditRecordView(record: AuditRecord): AuditRecordView {
  return {
    eventId: record.eventId,
    eventType: record.eventType,
    occurredAt: record.occurredAt.toISOString(),
    recordedAt: record.recordedAt.toISOString(),
    producer: record.producer,
    version: record.version,
    actor: {
      userId: record.actorUserId,
      ip: maskIp(record.actorIp),
    },
    payload: record.payload,
    traceId: record.traceId,
  };
}

/**
 * Masks the host portion of the actor IP in query responses (data minimization,
 * doc 5.6): enough to correlate a subnet without exposing the exact address.
 * IPv4 keeps the first two octets; IPv6 keeps the first two hextets.
 */
export function maskIp(ip: string | null): string | null {
  if (!ip) {
    return ip;
  }
  if (ip.includes('.')) {
    const octets = ip.split('.');
    if (octets.length === 4) {
      return `${octets[0]}.${octets[1]}.*.*`;
    }
    return ip;
  }
  if (ip.includes(':')) {
    const hextets = ip.split(':');
    if (hextets.length > 2) {
      const kept = hextets.slice(0, 2).filter((h) => h.length > 0);
      return `${kept.join(':')}::*`;
    }
    return ip;
  }
  return ip;
}
