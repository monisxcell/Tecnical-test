import {
  DomainEvent,
  EventActor,
  USER_PRODUCER,
  UserRoutingKey,
  UserRoutingKeys,
} from './domain-event';

export interface UserRegisteredPayload {
  userId: string;
  email: string; // masked
  name: string;
}

export interface UserUpdatedPayload {
  userId: string;
  email: string; // masked
  changed: string[]; // names of the fields that changed
}

export interface UserDeletedPayload {
  userId: string;
  email: string; // masked
}

/**
 * Factory that stamps the common envelope fields. Kept as a pure helper so use
 * cases can build events deterministically (eventId/occurredAt are injected).
 */
export function buildUserEvent<P>(params: {
  eventId: string;
  routingKey: UserRoutingKey;
  occurredAt: Date;
  actor: EventActor;
  payload: P;
  traceId: string | null;
  version?: number;
}): DomainEvent<P> {
  return {
    eventId: params.eventId,
    eventType: params.routingKey,
    occurredAt: params.occurredAt.toISOString(),
    producer: USER_PRODUCER,
    version: params.version ?? 1,
    actor: params.actor,
    payload: params.payload,
    traceId: params.traceId,
  };
}

export const UserEvents = { UserRoutingKeys };
