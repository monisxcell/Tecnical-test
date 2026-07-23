import { UpstreamUnavailableError } from '../../domain/errors/gateway-error';

/**
 * Raised by a breaker adapter when the circuit is open, so the application can
 * fail fast without hitting an unhealthy dependency (architecture doc 5.4).
 */
export class CircuitOpenError extends UpstreamUnavailableError {
  constructor(service: string) {
    super(service, 'circuit open');
  }
}

/** A per-dependency circuit breaker guarding a single async action. */
export interface CircuitBreaker {
  execute<T>(action: () => Promise<T>): Promise<T>;
}

/**
 * Supplies one breaker per named downstream service (bulkheading: a failing
 * dependency trips only its own breaker). Infrastructure implements this on top
 * of a breaker library (opossum).
 */
export interface CircuitBreakerRegistry {
  for(service: string): CircuitBreaker;
}
