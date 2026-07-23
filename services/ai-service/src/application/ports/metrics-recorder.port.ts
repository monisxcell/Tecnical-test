/** A single request's evaluation record. */
export interface RequestMetric {
  operation: 'query' | 'report';
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  model: string;
  grounded: boolean;
}

/** Aggregated view exposed by GET /api/ai/metrics. */
export interface MetricsSnapshot {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  groundedRate: number;
  byOperation: Record<string, { count: number; avgLatencyMs: number; costUsd: number }>;
}

/**
 * Collects per-request evaluation metrics (latency, tokens, cost, grounding) so
 * they can be aggregated and exposed. Kept behind a port so the use cases do
 * not depend on any concrete metrics backend.
 */
export interface MetricsRecorder {
  record(metric: RequestMetric): void;
  snapshot(): MetricsSnapshot;
}
