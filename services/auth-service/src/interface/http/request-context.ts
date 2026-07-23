import { Request } from 'express';

/** Extracts the correlation id propagated across services for tracing. */
export function traceIdOf(request: Request): string | null {
  const header =
    (request.headers['x-request-id'] as string | undefined) ??
    (request.headers['x-trace-id'] as string | undefined) ??
    (request.headers['x-correlation-id'] as string | undefined);
  return header ?? null;
}

/**
 * Client IP for auditing. Relies on Express `trust proxy` (configured in
 * bootstrap) to derive `req.ip` from a trusted proxy hop, instead of reading
 * the raw, spoofable `X-Forwarded-For` header directly.
 */
export function clientIpOf(request: Request): string | null {
  return request.ip ?? request.socket?.remoteAddress ?? null;
}
