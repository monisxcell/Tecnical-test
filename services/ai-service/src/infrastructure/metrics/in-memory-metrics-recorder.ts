import { Injectable } from '@nestjs/common';
import {
  MetricsRecorder,
  MetricsSnapshot,
  RequestMetric,
} from '../../application/ports/metrics-recorder.port';

interface OperationAgg {
  count: number;
  latencySum: number;
  costSum: number;
}

/**
 * In-process aggregation of evaluation metrics. Sufficient for a single
 * stateless replica and for local operation; in a scaled deployment this port
 * would be backed by a shared store or a metrics exporter (e.g. Prometheus).
 */
@Injectable()
export class InMemoryMetricsRecorder implements MetricsRecorder {
  private totalRequests = 0;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;
  private totalCostUsd = 0;
  private latencySum = 0;
  private groundedCount = 0;
  private readonly byOperation = new Map<string, OperationAgg>();

  record(metric: RequestMetric): void {
    this.totalRequests += 1;
    this.totalInputTokens += metric.inputTokens;
    this.totalOutputTokens += metric.outputTokens;
    this.totalCostUsd += metric.costUsd;
    this.latencySum += metric.latencyMs;
    if (metric.grounded) {
      this.groundedCount += 1;
    }
    const agg = this.byOperation.get(metric.operation) ?? {
      count: 0,
      latencySum: 0,
      costSum: 0,
    };
    agg.count += 1;
    agg.latencySum += metric.latencyMs;
    agg.costSum += metric.costUsd;
    this.byOperation.set(metric.operation, agg);
  }

  snapshot(): MetricsSnapshot {
    const round = (n: number): number => Math.round(n * 1e6) / 1e6;
    const byOperation: MetricsSnapshot['byOperation'] = {};
    for (const [op, agg] of this.byOperation.entries()) {
      byOperation[op] = {
        count: agg.count,
        avgLatencyMs: agg.count > 0 ? round(agg.latencySum / agg.count) : 0,
        costUsd: round(agg.costSum),
      };
    }
    return {
      totalRequests: this.totalRequests,
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
      totalCostUsd: round(this.totalCostUsd),
      avgLatencyMs:
        this.totalRequests > 0 ? round(this.latencySum / this.totalRequests) : 0,
      groundedRate:
        this.totalRequests > 0
          ? round(this.groundedCount / this.totalRequests)
          : 0,
      byOperation,
    };
  }
}
