import {
  GatewayError,
  UpstreamServerError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';
import {
  CircuitBreakerRegistry,
  CircuitOpenError,
} from '../ports/circuit-breaker.port';
import {
  HttpClient,
  UpstreamRequest,
  UpstreamResponse,
} from '../ports/http-client.port';
import { LoggerPort } from '../ports/logger.port';

export interface ProxyParams {
  /** Logical downstream name; selects the circuit breaker (bulkhead). */
  service: string;
  method: string;
  /** Fully-resolved downstream URL (base + original path + query). */
  url: string;
  headers: Record<string, string>;
  body?: Buffer;
  timeoutMs: number;
  /** Max additional retries for idempotent requests. */
  retries: number;
  /** Base backoff in ms; doubles per attempt (exponential). */
  retryBackoffMs: number;
}

export type Sleep = (ms: number) => Promise<void>;

const defaultSleep: Sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Forwards a request to a downstream service through its circuit breaker, with
 * an explicit per-call timeout and bounded exponential backoff retries limited
 * to idempotent methods (architecture doc 5.4). The circuit breaker fails fast
 * when a dependency is unhealthy, so retries never pile onto an open circuit.
 *
 * This is pure orchestration over the {@link HttpClient} and
 * {@link CircuitBreakerRegistry} ports: no framework, no transport library.
 */
export class ProxyRequestUseCase {
  private readonly retryableStatuses: Set<number>;

  constructor(
    private readonly http: HttpClient,
    private readonly breakers: CircuitBreakerRegistry,
    private readonly logger: LoggerPort,
    private readonly sleep: Sleep = defaultSleep,
    retryableStatuses: number[] = [502, 503, 504],
  ) {
    this.retryableStatuses = new Set(retryableStatuses);
  }

  async execute(params: ProxyParams): Promise<UpstreamResponse> {
    const breaker = this.breakers.for(params.service);
    const idempotent = IDEMPOTENT_METHODS.has(params.method.toUpperCase());
    const maxAttempts = idempotent ? Math.max(1, params.retries + 1) : 1;

    const request: UpstreamRequest = {
      method: params.method,
      url: params.url,
      headers: params.headers,
      body: params.body,
      timeoutMs: params.timeoutMs,
    };

    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        // Run the checked send inside the breaker so a downstream that is "alive
        // but sick" (5xx) counts as a failure for opossum, not a success.
        return await breaker.execute(() =>
          this.sendChecked(request, params.service),
        );
      } catch (err) {
        lastError = err;

        // Open circuit: respond immediately; retrying would be pointless and
        // would defeat the fail-fast protection.
        if (err instanceof CircuitOpenError) {
          this.logger.warn('Circuit open, failing fast', {
            service: params.service,
            method: params.method,
          });
          throw err;
        }

        if (attempt < maxAttempts) {
          const delay = params.retryBackoffMs * 2 ** (attempt - 1);
          this.logger.warn('Upstream call failed, retrying', {
            service: params.service,
            method: params.method,
            attempt,
            delayMs: delay,
          });
          await this.sleep(delay);
          continue;
        }
      }
    }

    this.logger.error('Upstream call exhausted retries', {
      service: params.service,
      method: params.method,
      attempts: maxAttempts,
    });

    // Preserve the transport-accurate status (timeout vs unavailable) when the
    // adapter mapped it to a gateway error; otherwise surface a 503.
    if (lastError instanceof GatewayError) {
      throw lastError;
    }
    throw new UpstreamUnavailableError(params.service);
  }

  /**
   * Performs the call and converts a configured server-error status into a
   * failure so it triggers retries (idempotent methods) and trips the breaker.
   * Other statuses (2xx/3xx/4xx) are relayed as-is: a 4xx is a healthy service
   * rejecting the request, not a dependency failure.
   */
  private async sendChecked(
    request: UpstreamRequest,
    service: string,
  ): Promise<UpstreamResponse> {
    const response = await this.http.send(request);
    if (this.retryableStatuses.has(response.status)) {
      throw new UpstreamServerError(service, response.status);
    }
    return response;
  }
}
