import { estimateCost } from './cost-estimator';

describe('estimateCost', () => {
  const rates = { inputPerMillionUsd: 5, outputPerMillionUsd: 25 };

  it('computes input and output cost from token usage', () => {
    const cost = estimateCost(
      {
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 0,
      },
      rates,
    );
    expect(cost.inputCostUsd).toBeCloseTo(5, 6);
    expect(cost.outputCostUsd).toBeCloseTo(25, 6);
    expect(cost.totalCostUsd).toBeCloseTo(30, 6);
    expect(cost.totalTokens).toBe(2_000_000);
  });

  it('prices cache reads at ~10% of the input rate', () => {
    const cost = estimateCost(
      {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadInputTokens: 1_000_000,
        cacheCreationInputTokens: 0,
      },
      rates,
    );
    expect(cost.inputCostUsd).toBeCloseTo(0.5, 6);
  });

  it('prices cache creation at ~1.25x of the input rate', () => {
    const cost = estimateCost(
      {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 1_000_000,
      },
      rates,
    );
    expect(cost.inputCostUsd).toBeCloseTo(6.25, 6);
  });

  it('tolerates missing usage fields', () => {
    const cost = estimateCost(
      {
        inputTokens: 100,
        outputTokens: 50,
      } as never,
      rates,
    );
    expect(cost.cachedInputTokens).toBe(0);
    expect(cost.totalTokens).toBe(150);
  });
});
