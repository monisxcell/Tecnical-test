/** Method + URL + headers + optional body for a single downstream call. */
export interface UpstreamRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: Buffer;
  /** Hard per-call time budget in milliseconds. */
  timeoutMs: number;
}

export interface UpstreamResponse {
  status: number;
  headers: Record<string, string>;
  /**
   * `Set-Cookie` values kept as a separate list: multiple cookies must not be
   * folded into one comma-joined header, so they are relayed individually.
   */
  setCookies?: string[];
  body: Buffer;
}

/**
 * Outbound HTTP port. The application orchestrates proxying/aggregation against
 * this abstraction; infrastructure supplies a concrete client (fetch/undici).
 * Implementations MUST translate transport faults into the gateway's domain
 * errors ({@link UpstreamTimeoutError}/{@link UpstreamUnavailableError}) so the
 * use cases never depend on a transport library.
 */
export interface HttpClient {
  send(request: UpstreamRequest): Promise<UpstreamResponse>;
}
