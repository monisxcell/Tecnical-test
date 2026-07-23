import { MetricsRecorder, MetricsSnapshot } from '../ports/metrics-recorder.port';

/** Exposes the aggregated evaluation metrics (latency, tokens, cost, grounding). */
export class GetMetricsUseCase {
  constructor(private readonly metrics: MetricsRecorder) {}

  execute(): MetricsSnapshot {
    return this.metrics.snapshot();
  }
}
