/**
 * Stable domain-event envelope shared across services (architecture doc section
 * 3.2). audit-service is a pure consumer: it binds `#` to the `domain.events`
 * topic exchange and therefore receives every event (auth.*, user.*, role.*).
 * `version` allows the schema to evolve without breaking this consumer.
 */
export interface EventActor {
  userId: string | null;
  ip: string | null;
}

export interface DomainEventEnvelope<P = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  occurredAt: string; // ISO-8601 UTC
  producer: string;
  version: number;
  actor: EventActor;
  payload: P;
  traceId: string | null;
}
