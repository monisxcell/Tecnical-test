import {
  LlmClient,
  LlmCompletion,
  LlmRequest,
} from '../../application/ports/llm-client.port';
import {
  LlmRateLimitedError,
  LlmUnavailableError,
} from '../../domain/errors/domain-error';

/** Normalised subset of the Anthropic messages response consumed here. */
export interface AnthropicResponse {
  content: Array<{ type: string; text?: string }>;
  model: string;
  stop_reason: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
}

export interface AnthropicRequestParams {
  model: string;
  max_tokens: number;
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export type CreateMessageFn = (
  params: AnthropicRequestParams,
) => Promise<AnthropicResponse>;

export interface ClaudeConfig {
  model: string;
  maxRetries: number;
  retryBackoffMs: number;
}

export interface ClaudeDeps {
  createMessage: CreateMessageFn;
  /** Injectable sleep so backoff is instant and deterministic in tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable RNG for jitter so backoff timing is deterministic in tests. */
  random?: () => number;
}

/**
 * Anthropic Claude adapter (messages API) implementing the {@link LlmClient}
 * port. Robustness lives here so the use cases stay provider-agnostic:
 *
 * - Rate limiting (HTTP 429): retried with exponential backoff up to
 *   `maxRetries`, honouring `retry-after` when present; then surfaced as a
 *   domain {@link LlmRateLimitedError}.
 * - Timeouts / connection / 5xx: mapped to {@link LlmUnavailableError}.
 * - The API key is held only by the injected `createMessage` closure and is
 *   never logged or returned.
 *
 * The actual SDK client is built in a separate factory (excluded from coverage);
 * this class is exercised in tests with a fake `createMessage`.
 */
export class ClaudeLlmClient implements LlmClient {
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;

  constructor(
    private readonly config: ClaudeConfig,
    private readonly deps: ClaudeDeps,
  ) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.random = deps.random ?? Math.random;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    let attempt = 0;
    for (;;) {
      try {
        const res = await this.deps.createMessage({
          model: this.config.model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: request.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        });
        return this.parse(res);
      } catch (err) {
        const status = this.statusOf(err);
        if (status === 429 && attempt < this.config.maxRetries) {
          const base =
            this.retryAfterMs(err) ??
            this.config.retryBackoffMs * Math.pow(2, attempt);
          // Full-ish jitter (50%-100% of the base delay) to avoid a thundering
          // herd of clients retrying in lockstep after a shared 429.
          const wait = Math.round(base * (0.5 + this.random() * 0.5));
          attempt += 1;
          await this.sleep(wait);
          continue;
        }
        throw this.mapError(err, status);
      }
    }
  }

  private parse(res: AnthropicResponse): LlmCompletion {
    const text = res.content
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('')
      .trim();
    return {
      text,
      model: res.model,
      stopReason: res.stop_reason,
      usage: {
        inputTokens: res.usage?.input_tokens ?? 0,
        outputTokens: res.usage?.output_tokens ?? 0,
        cacheReadInputTokens: res.usage?.cache_read_input_tokens ?? 0,
        cacheCreationInputTokens: res.usage?.cache_creation_input_tokens ?? 0,
      },
    };
  }

  private statusOf(err: unknown): number | undefined {
    const status = (err as { status?: number }).status;
    return typeof status === 'number' ? status : undefined;
  }

  private retryAfterMs(err: unknown): number | null {
    const headers = (err as { headers?: Record<string, string> }).headers;
    const raw = headers?.['retry-after'];
    const seconds = Number(raw);
    return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
  }

  private mapError(err: unknown, status?: number): Error {
    if (status === 429) {
      return new LlmRateLimitedError();
    }
    const name = (err as { name?: string }).name ?? '';
    if (
      status === undefined ||
      status >= 500 ||
      name === 'APIConnectionTimeoutError' ||
      name === 'APIConnectionError' ||
      name === 'AbortError'
    ) {
      return new LlmUnavailableError(
        `Claude request failed${status ? ` (status ${status})` : ''}`,
      );
    }
    // Client errors (4xx other than 429): surface as unavailable to avoid
    // leaking provider internals; details stay in the message only.
    return new LlmUnavailableError(`Claude request rejected (status ${status})`);
  }
}
