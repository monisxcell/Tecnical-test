/**
 * Defense-in-depth sanitization for event payloads (architecture doc 5.6:
 * "sensitive data never travels in audit logs"). Because audit-service is the
 * aggregation point for EVERY domain event, it does not trust producers to have
 * stripped secrets: it redacts well-known sensitive keys before persisting, and
 * caps nesting depth to bound processing cost (DoS guard).
 *
 * Pure domain logic: no framework or persistence concerns.
 */
export const REDACTED = '[REDACTED]';
export const TRUNCATED = '[TRUNCATED]';
export const DEFAULT_MAX_PAYLOAD_DEPTH = 8;

/**
 * Substrings matched (case-insensitive) against normalized keys (separators
 * removed). Covers credentials, tokens and common PII identifiers.
 */
export const SENSITIVE_KEY_PATTERNS: readonly string[] = [
  'password',
  'passwd',
  'pwd',
  'secret',
  'token', // matches accessToken, refreshToken, csrfToken, ...
  'authorization',
  'apikey',
  'ssn',
  'creditcard',
  'cardnumber',
  'cvv',
  'privatekey',
];

/** Normalizes a key for matching: lowercase, strip `_`, `-` and spaces. */
function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[\s_-]/g, '');
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key);
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Recursively redacts sensitive keys and truncates any content deeper than
 * `maxDepth`. Arrays and plain objects are traversed; scalars pass through.
 */
export function sanitizePayload(
  payload: Record<string, unknown>,
  maxDepth: number = DEFAULT_MAX_PAYLOAD_DEPTH,
): Record<string, unknown> {
  return sanitizeValue(payload, maxDepth, 0) as Record<string, unknown>;
}

function sanitizeValue(value: unknown, maxDepth: number, depth: number): unknown {
  if (depth >= maxDepth) {
    // Beyond the allowed depth we keep a marker instead of the nested content,
    // preserving the audit record without unbounded traversal.
    return value !== null && typeof value === 'object' ? TRUNCATED : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, maxDepth, depth + 1));
  }

  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSensitiveKey(key)
        ? REDACTED
        : sanitizeValue(val, maxDepth, depth + 1);
    }
    return out;
  }

  return value;
}
