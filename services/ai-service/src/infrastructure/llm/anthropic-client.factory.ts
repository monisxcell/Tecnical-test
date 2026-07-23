import Anthropic from '@anthropic-ai/sdk';
import {
  AnthropicRequestParams,
  AnthropicResponse,
  CreateMessageFn,
} from './claude-llm-client';

export interface AnthropicFactoryConfig {
  apiKey: string;
  timeoutMs: number;
}

/**
 * Builds the concrete `createMessage` function backed by the Anthropic SDK.
 * Isolated in its own file (excluded from unit coverage) so the SDK never loads
 * during tests. The API key is captured in this closure only — never logged.
 *
 * SDK-level retries are disabled (`maxRetries: 0`) because retry/backoff on 429
 * is owned by {@link ClaudeLlmClient}, keeping that policy testable.
 */
export function createAnthropicMessageFn(
  config: AnthropicFactoryConfig,
): CreateMessageFn {
  const client = new Anthropic({
    apiKey: config.apiKey,
    timeout: config.timeoutMs,
    maxRetries: 0,
  });

  return async (params: AnthropicRequestParams): Promise<AnthropicResponse> => {
    const res = await client.messages.create({
      model: params.model,
      max_tokens: params.max_tokens,
      system: params.system,
      messages: params.messages,
    });
    return res as unknown as AnthropicResponse;
  };
}
