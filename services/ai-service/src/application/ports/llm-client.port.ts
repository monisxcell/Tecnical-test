/** A single turn in the conversation sent to the model. */
export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Token usage as reported by the model provider, used for cost accounting. */
export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

/** Normalised completion returned by the LLM adapter. */
export interface LlmCompletion {
  text: string;
  usage: LlmUsage;
  model: string;
  stopReason: string | null;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  maxTokens: number;
}

/**
 * Abstraction over the generation model (Anthropic Claude, messages API). The
 * adapter owns retries/backoff on 429, timeouts and error mapping so the use
 * cases depend only on this port and stay provider-agnostic and testable.
 */
export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmCompletion>;
}
