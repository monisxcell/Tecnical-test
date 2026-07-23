import { InMemoryMetricsRecorder } from './in-memory-metrics-recorder';

describe('InMemoryMetricsRecorder', () => {
  it('returns a zeroed snapshot before any request', () => {
    const snap = new InMemoryMetricsRecorder().snapshot();
    expect(snap.totalRequests).toBe(0);
    expect(snap.avgLatencyMs).toBe(0);
    expect(snap.groundedRate).toBe(0);
    expect(snap.byOperation).toEqual({});
  });

  it('aggregates totals, averages and grounded rate across operations', () => {
    const rec = new InMemoryMetricsRecorder();
    rec.record({
      operation: 'query',
      latencyMs: 100,
      inputTokens: 10,
      outputTokens: 5,
      costUsd: 0.01,
      model: 'm',
      grounded: true,
    });
    rec.record({
      operation: 'query',
      latencyMs: 300,
      inputTokens: 20,
      outputTokens: 5,
      costUsd: 0.02,
      model: 'm',
      grounded: false,
    });
    rec.record({
      operation: 'report',
      latencyMs: 200,
      inputTokens: 30,
      outputTokens: 10,
      costUsd: 0.03,
      model: 'm',
      grounded: true,
    });

    const snap = rec.snapshot();
    expect(snap.totalRequests).toBe(3);
    expect(snap.totalInputTokens).toBe(60);
    expect(snap.totalOutputTokens).toBe(20);
    expect(snap.totalCostUsd).toBeCloseTo(0.06, 6);
    expect(snap.avgLatencyMs).toBeCloseTo(200, 6);
    expect(snap.groundedRate).toBeCloseTo(2 / 3, 6);
    expect(snap.byOperation.query.count).toBe(2);
    expect(snap.byOperation.query.avgLatencyMs).toBeCloseTo(200, 6);
    expect(snap.byOperation.report.count).toBe(1);
  });
});
