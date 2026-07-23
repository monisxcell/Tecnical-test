import {
  AUTH_PRODUCER,
  AuthRoutingKey,
  AuthRoutingKeys,
  DomainEvent,
  EventActor,
} from './domain-event';

export interface LoginSucceededPayload {
  userId: string;
  email: string; // masked
}

export interface LoginFailedPayload {
  email: string; // masked
  reason: 'unknown_email' | 'bad_password';
}

export interface TokenRefreshedPayload {
  userId: string;
  refreshTokenId: string; // new jti
}

/**
 * Factory that stamps the common envelope fields. Kept as a pure helper so use
 * cases can build events deterministically (eventId/occurredAt are injected).
 */
export function buildAuthEvent<P>(params: {
  eventId: string;
  routingKey: AuthRoutingKey;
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
    producer: AUTH_PRODUCER,
    version: params.version ?? 1,
    actor: params.actor,
    payload: params.payload,
    traceId: params.traceId,
  };
}

export const AuthEvents = { AuthRoutingKeys };
