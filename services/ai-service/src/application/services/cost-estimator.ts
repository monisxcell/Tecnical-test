import { LlmUsage } from '../ports/llm-client.port';

export interface CostRates {
  /** USD per 1M input (prompt) tokens. */
  inputPerMillionUsd: number;
  /** USD per 1M output (completion) tokens. */
  outputPerMillionUsd: number;
}

export interface CostBreakdown {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  inputCostUsd: number;
  outputCostUsd: number;
  totalCostUsd: number;
}

/**
 * Converts the token usage reported by Claude into a monetary cost estimate.
 * Cache reads are billed at ~10% of the input rate (see claude-api skill), so
 * they are priced separately and the full-cost input tokens are the uncached
 * ones. Pure function — deterministic and unit tested.
 */
export function estimateCost(usage: LlmUsage, rates: CostRates): CostBreakdown {
  const cachedInputTokens = usage.cacheReadInputTokens ?? 0;
  const fullInputTokens = usage.inputTokens ?? 0;
  const cacheCreationTokens = usage.cacheCreationInputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;

  const inPrice = rates.inputPerMillionUsd / 1_000_000;
  const outPrice = rates.outputPerMillionUsd / 1_000_000;

  // Full price for uncached input + cache writes (~1.25x); cache reads ~0.1x.
  const inputCostUsd =
    fullInputTokens * inPrice +
    cacheCreationTokens * inPrice * 1.25 +
    cachedInputTokens * inPrice * 0.1;
  const outputCostUsd = outputTokens * outPrice;

  const round = (n: number): number => Math.round(n * 1e6) / 1e6;

  return {
    inputTokens: fullInputTokens,
    outputTokens,
    cachedInputTokens,
    totalTokens: fullInputTokens + cacheCreationTokens + cachedInputTokens + outputTokens,
    inputCostUsd: round(inputCostUsd),
    outputCostUsd: round(outputCostUsd),
    totalCostUsd: round(inputCostUsd + outputCostUsd),
  };
}
