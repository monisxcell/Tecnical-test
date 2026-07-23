import { randomUUID } from 'crypto';
import { Request } from 'express';

/**
 * Correlation id for the request. The gateway is the trust boundary and the
 * origin of the trace, so it always mints a fresh id rather than honoring a
 * client-supplied `x-request-id`/`x-trace-id`/`x-correlation-id` (which are
 * spoofable and could poison log correlation). The minted id is then propagated
 * to every downstream call for end-to-end tracing (architecture doc 3.2). If the
 * pino logger already assigned a request id for this request, it is reused so the
 * gateway's own access log and the forwarded id match.
 */
export function traceIdOf(request: Request): string {
  return (request as Request & { id?: string }).id ?? randomUUID();
}

/**
 * Client IP for forwarding. Relies on Express `trust proxy` to derive `req.ip`
 * instead of trusting a raw, spoofable header.
 */
export function clientIpOf(request: Request): string | null {
  return request.ip ?? request.socket?.remoteAddress ?? null;
}
