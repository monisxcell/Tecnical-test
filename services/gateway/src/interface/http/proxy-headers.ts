/**
 * Headers that must NOT be forwarded verbatim to a downstream service:
 * - hop-by-hop / transport headers (RFC 7230 §6.1),
 * - host / content-length, which we recompute,
 * - client-supplied forwarding/trust headers (`x-forwarded-*`, `x-real-ip`).
 *   These are stripped and then re-set from the single IP the gateway verified
 *   (via `trust proxy`), so a client cannot spoof its source IP toward the
 *   auditing or downstream rate-limiting layers.
 */
const STRIPPED_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
]);

export interface DownstreamHeaderContext {
  traceId: string;
  clientIp: string | null;
  /** Byte length of the forwarded body, when present. */
  contentLength?: number;
}

/**
 * Builds the header set for a downstream call. Preserves end-to-end headers
 * (notably `Authorization`, so each service re-validates the JWT and applies its
 * own fine-grained authorization) and injects correlation/forwarding headers.
 * Pure function: no Express/Nest types, trivially unit-testable.
 */
export function buildDownstreamHeaders(
  incoming: Record<string, string | string[] | undefined>,
  ctx: DownstreamHeaderContext,
): Record<string, string> {
  const headers: Record<string, string> = {};

  for (const [rawKey, rawValue] of Object.entries(incoming)) {
    const key = rawKey.toLowerCase();
    if (STRIPPED_HEADERS.has(key) || rawValue === undefined) {
      continue;
    }
    headers[key] = Array.isArray(rawValue) ? rawValue.join(',') : rawValue;
  }

  // Correlation + forwarding metadata for downstream tracing/auditing.
  headers['x-request-id'] = ctx.traceId;
  // Set forwarding headers from the single verified client IP only (any inbound
  // x-forwarded-* / x-real-ip were stripped above), so downstream sees a trusted,
  // non-spoofable source address.
  if (ctx.clientIp) {
    headers['x-forwarded-for'] = ctx.clientIp;
    headers['x-real-ip'] = ctx.clientIp;
  }

  if (ctx.contentLength !== undefined) {
    headers['content-length'] = String(ctx.contentLength);
  }

  return headers;
}
