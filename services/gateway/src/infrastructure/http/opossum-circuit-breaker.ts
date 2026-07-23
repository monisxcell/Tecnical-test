import CircuitBreaker from 'opossum';
import {
  CircuitBreaker as CircuitBreakerPort,
  CircuitBreakerRegistry,
  CircuitOpenError,
} from '../../application/ports/circuit-breaker.port';

export interface BreakerOptions {
  timeoutMs: number;
  errorThresholdPercentage: number;
  resetTimeoutMs: number;
  volumeThreshold: number;
}

/**
 * Wraps a single opossum breaker behind the application {@link CircuitBreakerPort}.
 * The breaker guards a generic action `() => Promise<T>`; when the circuit is
 * open it rejects fast, which we surface as {@link CircuitOpenError} so the
 * proxy use case can fail fast instead of hammering an unhealthy dependency.
 */
export class OpossumCircuitBreaker implements CircuitBreakerPort {
  private readonly breaker: CircuitBreaker<[() => Promise<unknown>], unknown>;

  constructor(
    private readonly service: string,
    options: BreakerOptions,
  ) {
    this.breaker = new CircuitBreaker(
      (action: () => Promise<unknown>) => action(),
      {
        timeout: options.timeoutMs,
        errorThresholdPercentage: options.errorThresholdPercentage,
        resetTimeout: options.resetTimeoutMs,
        volumeThreshold: options.volumeThreshold,
        // The breaker itself must never throw its own errors as failures we
        // retry; opossum handles state, we map the outcome below.
        name: service,
      },
    );
  }

  async execute<T>(action: () => Promise<T>): Promise<T> {
    if (this.breaker.opened) {
      throw new CircuitOpenError(this.service);
    }
    try {
      return (await this.breaker.fire(action)) as T;
    } catch (err) {
      if (this.isOpenError(err) || this.breaker.opened) {
        throw new CircuitOpenError(this.service);
      }
      throw err;
    }
  }

  private isOpenError(err: unknown): boolean {
    const code = (err as { code?: string })?.code;
    const message = (err as Error)?.message ?? '';
    return code === 'EOPENBREAKER' || /breaker is open/i.test(message);
  }
}

/**
 * Lazily builds one breaker per downstream service (bulkhead isolation): a
 * failing dependency trips only its own circuit and never starves the others.
 */
export class OpossumCircuitBreakerRegistry implements CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreakerPort>();

  constructor(private readonly options: BreakerOptions) {}

  for(service: string): CircuitBreakerPort {
    let breaker = this.breakers.get(service);
    if (!breaker) {
      breaker = new OpossumCircuitBreaker(service, this.options);
      this.breakers.set(service, breaker);
    }
    return breaker;
  }
}
