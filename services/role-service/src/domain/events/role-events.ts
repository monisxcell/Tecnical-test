import {
  DomainEvent,
  EventActor,
  ROLE_PRODUCER,
  RoleRoutingKey,
  RoleRoutingKeys,
} from './domain-event';

export interface RoleAssignedPayload {
  userId: string;
  roleId: string;
  roleName: string;
}

export interface RoleRevokedPayload {
  userId: string;
  roleId: string;
  roleName: string;
}

export interface RoleCreatedPayload {
  roleId: string;
  name: string;
  permissions: string[];
}

export interface RoleUpdatedPayload {
  roleId: string;
  name: string;
  changed: string[]; // names of the fields that changed
}

export interface RoleDeletedPayload {
  roleId: string;
  name: string;
}

/**
 * Factory that stamps the common envelope fields. Kept as a pure helper so use
 * cases can build events deterministically (eventId/occurredAt are injected).
 */
export function buildRoleEvent<P>(params: {
  eventId: string;
  routingKey: RoleRoutingKey;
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
    producer: ROLE_PRODUCER,
    version: params.version ?? 1,
    actor: params.actor,
    payload: params.payload,
    traceId: params.traceId,
  };
}

export const RoleEvents = { RoleRoutingKeys };
