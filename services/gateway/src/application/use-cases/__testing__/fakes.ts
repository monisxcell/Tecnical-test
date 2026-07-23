import {
  CircuitBreaker,
  CircuitBreakerRegistry,
} from '../../ports/circuit-breaker.port';
import {
  HttpClient,
  UpstreamRequest,
  UpstreamResponse,
} from '../../ports/http-client.port';
import { LoggerPort } from '../../ports/logger.port';

/** No-op logger for use cases under test. */
export class FakeLogger implements LoggerPort {
  readonly warns: { message: string; context?: Record<string, unknown> }[] = [];
  readonly errors: { message: string; context?: Record<string, unknown> }[] =
    [];
  warn(message: string, context?: Record<string, unknown>): void {
    this.warns.push({ message, context });
  }
  error(message: string, context?: Record<string, unknown>): void {
    this.errors.push({ message, context });
  }
}

/** Circuit breaker that simply runs the action (pass-through). */
export class PassthroughBreaker implements CircuitBreaker {
  execute<T>(action: () => Promise<T>): Promise<T> {
    return action();
  }
}

export class PassthroughBreakerRegistry implements CircuitBreakerRegistry {
  readonly breaker = new PassthroughBreaker();
  for(): CircuitBreaker {
    return this.breaker;
  }
}

/** Registry whose breaker always rejects with the given error. */
export class RejectingBreakerRegistry implements CircuitBreakerRegistry {
  constructor(private readonly error: Error) {}
  for(): CircuitBreaker {
    return {
      execute: () => Promise.reject(this.error),
    };
  }
}

/** Programmable HTTP client: queues responses/errors per call. */
export class FakeHttpClient implements HttpClient {
  readonly calls: UpstreamRequest[] = [];
  private outcomes: (UpstreamResponse | Error)[] = [];

  queue(...outcomes: (UpstreamResponse | Error)[]): this {
    this.outcomes.push(...outcomes);
    return this;
  }

  send(request: UpstreamRequest): Promise<UpstreamResponse> {
    this.calls.push(request);
    const outcome = this.outcomes.shift();
    if (outcome instanceof Error) {
      return Promise.reject(outcome);
    }
    if (!outcome) {
      throw new Error('FakeHttpClient: no queued outcome');
    }
    return Promise.resolve(outcome);
  }
}

export function response(
  status: number,
  body: unknown = {},
  headers: Record<string, string> = { 'content-type': 'application/json' },
): UpstreamResponse {
  return {
    status,
    headers,
    body: Buffer.from(JSON.stringify(body)),
  };
}
