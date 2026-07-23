import { Request } from 'express';

/** Extracts the correlation id propagated across services for tracing. */
export function traceIdOf(request: Request): string | null {
  const header =
    (request.headers['x-request-id'] as string | undefined) ??
    (request.headers['x-trace-id'] as string | undefined) ??
    (request.headers['x-correlation-id'] as string | undefined);
  return header ?? null;
}

/** Extracts the raw bearer token so it can be propagated to user-service. */
export function bearerTokenOf(request: Request): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const [scheme, value] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
  return value.trim();
}
