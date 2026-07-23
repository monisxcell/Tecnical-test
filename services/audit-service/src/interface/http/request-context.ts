import { Request } from 'express';

/** Extracts the correlation id propagated across services for tracing. */
export function traceIdOf(request: Request): string | null {
  const header =
    (request.headers['x-request-id'] as string | undefined) ??
    (request.headers['x-trace-id'] as string | undefined) ??
    (request.headers['x-correlation-id'] as string | undefined);
  return header ?? null;
}
