import {
  LlmRateLimitedError,
  LlmUnavailableError,
} from '../../domain/errors/domain-error';
import { AnthropicResponse, ClaudeLlmClient } from './claude-llm-client';

const config = { model: 'claude-test', maxRetries: 2, retryBackoffMs: 10 };

function okResponse(overrides?: Partial<AnthropicResponse>): AnthropicResponse {
  return {
    content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world.' }],
    model: 'claude-test',
    stop_reason: 'end_turn',
    usage: {
      input_tokens: 42,
      output_tokens: 7,
      cache_read_input_tokens: 3,
      cache_creation_input_tokens: 0,
    },
    ...overrides,
  };
}

describe('ClaudeLlmClient', () => {
  it('parses text blocks and usage from the response', async () => {
    const createMessage = jest.fn().mockResolvedValue(okResponse());
    const client = new ClaudeLlmClient(config, { createMessage, sleep: async () => {} });

    const out = await client.complete({
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
      maxTokens: 100,
    });

    expect(out.text).toBe('Hello world.');
    expect(out.usage.inputTokens).toBe(42);
    expect(out.usage.outputTokens).toBe(7);
    expect(out.usage.cacheReadInputTokens).toBe(3);
    expect(out.model).toBe('claude-test');
    expect(createMessage).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-test', max_tokens: 100, system: 'sys' }),
    );
  });

  it('retries on 429 with backoff then succeeds', async () => {
    const sleep = jest.fn().mockResolvedValue(undefined);
    const createMessage = jest
      .fn()
      .mockRejectedValueOnce({ status: 429 })
      .mockResolvedValueOnce(okResponse());
    const client = new ClaudeLlmClient(config, { createMessage, sleep });

    const out = await client.complete({
      system: 's',
      messages: [{ role: 'user', content: 'q' }],
      maxTokens: 10,
    });

    expect(out.text).toBe('Hello world.');
    expect(createMessage).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('honours retry-after header when present (jitter at max)', async () => {
    const sleep = jest.fn().mockResolvedValue(undefined);
    const createMessage = jest
      .fn()
      .mockRejectedValueOnce({ status: 429, headers: { 'retry-after': '2' } })
      .mockResolvedValueOnce(okResponse());
    // random=1 -> jitter factor 1.0 -> full retry-after delay.
    const client = new ClaudeLlmClient(config, {
      createMessage,
      sleep,
      random: () => 1,
    });
    await client.complete({ system: 's', messages: [], maxTokens: 10 });
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('applies bounded jitter (50%-100% of the base delay)', async () => {
    const sleep = jest.fn().mockResolvedValue(undefined);
    const createMessage = jest
      .fn()
      .mockRejectedValueOnce({ status: 429 })
      .mockResolvedValueOnce(okResponse());
    // random=0 -> minimum jitter factor 0.5 -> half of base (retryBackoffMs=10).
    const client = new ClaudeLlmClient(config, {
      createMessage,
      sleep,
      random: () => 0,
    });
    await client.complete({ system: 's', messages: [], maxTokens: 10 });
    expect(sleep).toHaveBeenCalledWith(5);
  });

  it('surfaces a rate-limit domain error after exhausting retries', async () => {
    const createMessage = jest.fn().mockRejectedValue({ status: 429 });
    const client = new ClaudeLlmClient(config, {
      createMessage,
      sleep: async () => {},
    });
    await expect(
      client.complete({ system: 's', messages: [], maxTokens: 10 }),
    ).rejects.toThrow(LlmRateLimitedError);
    // initial try + 2 retries
    expect(createMessage).toHaveBeenCalledTimes(3);
  });

  it('maps 5xx and connection errors to LlmUnavailableError', async () => {
    const client5xx = new ClaudeLlmClient(config, {
      createMessage: jest.fn().mockRejectedValue({ status: 503 }),
      sleep: async () => {},
    });
    await expect(
      client5xx.complete({ system: 's', messages: [], maxTokens: 10 }),
    ).rejects.toThrow(LlmUnavailableError);

    const clientConn = new ClaudeLlmClient(config, {
      createMessage: jest
        .fn()
        .mockRejectedValue({ name: 'APIConnectionTimeoutError' }),
      sleep: async () => {},
    });
    await expect(
      clientConn.complete({ system: 's', messages: [], maxTokens: 10 }),
    ).rejects.toThrow(LlmUnavailableError);
  });

  it('maps other 4xx errors to LlmUnavailableError without leaking details', async () => {
    const client = new ClaudeLlmClient(config, {
      createMessage: jest.fn().mockRejectedValue({ status: 400 }),
      sleep: async () => {},
    });
    await expect(
      client.complete({ system: 's', messages: [], maxTokens: 10 }),
    ).rejects.toThrow(LlmUnavailableError);
  });
});
