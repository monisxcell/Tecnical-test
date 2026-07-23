import { MetricsRecorder, MetricsSnapshot } from '../ports/metrics-recorder.port';
import { GetMetricsUseCase } from './get-metrics.use-case';

describe('GetMetricsUseCase', () => {
  it('returns the recorder snapshot', () => {
    const snapshot = { totalRequests: 3 } as MetricsSnapshot;
    const metrics: MetricsRecorder = {
      record: jest.fn(),
      snapshot: () => snapshot,
    };
    expect(new GetMetricsUseCase(metrics).execute()).toBe(snapshot);
  });
});
