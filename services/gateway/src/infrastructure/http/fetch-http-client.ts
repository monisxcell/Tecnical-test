import {
  HttpClient,
  UpstreamRequest,
  UpstreamResponse,
} from '../../application/ports/http-client.port';
import {
  UpstreamTimeoutError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';

/** Subset of the global `fetch` we depend on, injectable for testing. */
export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: Buffer;
    signal: AbortSignal;
  },
) => Promise<{
  status: number;
  headers: {
    forEach(cb: (value: string, key: string) => void): void;
    getSetCookie?(): string[];
  };
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

/**
 * Outbound HTTP client backed by the platform `fetch` (undici on Node 20). Each
 * call is bounded by an explicit timeout via `AbortController` and translates
 * transport faults into gateway domain errors, so the application layer never
 * sees a transport-specific exception (architecture doc 5.4).
 *
 * The `fetch` implementation is injected (defaulting to the global) to keep the
 * adapter unit-testable without real network access.
 */
export class FetchHttpClient implements HttpClient {
  constructor(private readonly fetchFn: FetchLike = globalThis.fetch as unknown as FetchLike) {}

  async send(request: UpstreamRequest): Promise<UpstreamResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request.timeoutMs);
    try {
      const response = await this.fetchFn(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        signal: controller.signal,
      });

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      // Preserve individual Set-Cookie values (undici exposes getSetCookie);
      // folding them into the comma-joined `headers` entry would corrupt them.
      const setCookies = response.headers.getSetCookie?.() ?? undefined;
      // Avoid relaying the collapsed set-cookie header alongside the split list.
      delete headers['set-cookie'];

      const buffer = Buffer.from(await response.arrayBuffer());
      return { status: response.status, headers, setCookies, body: buffer };
    } catch (err) {
      // AbortController signals a timeout with an AbortError.
      if (this.isAbort(err)) {
        throw new UpstreamTimeoutError(this.hostOf(request.url));
      }
      throw new UpstreamUnavailableError(
        this.hostOf(request.url),
        (err as Error).message,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private isAbort(err: unknown): boolean {
    return (
      err instanceof Error &&
      (err.name === 'AbortError' || err.name === 'TimeoutError')
    );
  }

  private hostOf(url: string): string {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  }
}
