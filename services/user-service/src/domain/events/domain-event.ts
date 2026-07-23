/**
 * Stable domain event contract shared across services (see architecture doc
 * section 3.2). Consumers (e.g. audit-service) rely on this shape; `version`
 * allows schema evolution without breaking them.
 */
export interface EventActor {
  userId: string | null;
  ip: string | null;
}

export interface DomainEvent<P = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  occurredAt: string; // ISO-8601 UTC
  producer: string;
  version: number;
  actor: EventActor;
  payload: P;
  traceId: string | null;
}

export const USER_PRODUCER = 'user-service';

export const UserRoutingKeys = {
  Registered: 'user.registered',
  Updated: 'user.updated',
  Deleted: 'user.deleted',
} as const;

export type UserRoutingKey =
  (typeof UserRoutingKeys)[keyof typeof UserRoutingKeys];
