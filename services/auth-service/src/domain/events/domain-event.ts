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

export const AUTH_PRODUCER = 'auth-service';

export const AuthRoutingKeys = {
  LoginSucceeded: 'auth.login.succeeded',
  LoginFailed: 'auth.login.failed',
  TokenRefreshed: 'auth.token.refreshed',
  // Integration event: a credential was created. user-service consumes it to
  // provision the matching profile (same id as the JWT `sub`).
  CredentialRegistered: 'auth.credential.registered',
} as const;

export type AuthRoutingKey =
  (typeof AuthRoutingKeys)[keyof typeof AuthRoutingKeys];
