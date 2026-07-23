/**
 * Framework-agnostic errors for the gateway. The interface layer maps these to
 * HTTP responses (each error carries the transport status it represents). The
 * gateway holds no business rules; these model edge/routing/resilience faults.
 */
export abstract class GatewayError extends Error {
  abstract readonly code: string;
  abstract readonly status: number;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** No downstream service is mapped to the requested path. */
export class RouteNotFoundError extends GatewayError {
  readonly code = 'ROUTE_NOT_FOUND';
  readonly status = 404;
  constructor(path: string) {
    super(`No downstream route for "${path}"`);
  }
}

/** A downstream service refused the connection or returned a transport error. */
export class UpstreamUnavailableError extends GatewayError {
  readonly code = 'UPSTREAM_UNAVAILABLE';
  readonly status = 503;
  constructor(service: string, detail?: string) {
    super(
      `Service "${service}" is temporarily unavailable` +
        (detail ? `: ${detail}` : ''),
    );
  }
}

/** A downstream call exceeded its time budget. */
export class UpstreamTimeoutError extends GatewayError {
  readonly code = 'UPSTREAM_TIMEOUT';
  readonly status = 504;
  constructor(service: string) {
    super(`Service "${service}" did not respond in time`);
  }
}

/**
 * A downstream service responded but with a server-error status configured as a
 * failure (e.g. 502/503/504). Surfaced as a gateway error so it counts toward the
 * circuit breaker and triggers idempotent retries (architecture doc 5.4): a
 * service that is "alive but sick" must still trip fail-fast protection.
 */
export class UpstreamServerError extends GatewayError {
  readonly code = 'UPSTREAM_SERVER_ERROR';
  readonly status: number;
  constructor(service: string, status: number) {
    super(`Service "${service}" returned an error status ${status}`);
    this.status = status;
  }
}

/** The bearer token was missing or failed verification at the edge. */
export class InvalidTokenError extends GatewayError {
  readonly code = 'INVALID_TOKEN';
  readonly status = 401;
  constructor(message = 'Missing, invalid or expired token') {
    super(message);
  }
}
