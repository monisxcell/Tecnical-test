import { DomainEvent } from '../../domain/events/domain-event';

/**
 * Publishes domain events to the messaging backbone. Failures must never break
 * the critical path of the operation that produced the event.
 */
export interface EventPublisher {
  publish(routingKey: string, event: DomainEvent<unknown>): Promise<void>;
}
