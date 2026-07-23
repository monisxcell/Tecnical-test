/**
 * Produces the single canonical path used for the public-route check, downstream
 * routing and (implicitly) authorization decisions. Deriving all of them from one
 * normalized value removes any inconsistency between what the edge guard sees and
 * what the proxy routes on (defense in depth against parser-differential
 * bypasses).
 *
 * Normalization: drop the query/fragment, percent-decode once (best-effort), and
 * collapse duplicate slashes.
 */
export function normalizePath(rawUrl: string): string {
  const withoutQuery = rawUrl.split('?')[0].split('#')[0];

  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    // Malformed percent-encoding: keep the raw form rather than throwing, so the
    // request is still evaluated (and will simply fail to match any route).
    decoded = withoutQuery;
  }

  const collapsed = decoded.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') || '/' : collapsed;
}
