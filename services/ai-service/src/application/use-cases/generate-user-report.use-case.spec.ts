import { LlmClient, LlmCompletion } from '../ports/llm-client.port';
import { LoggerPort } from '../ports/logger.port';
import { MetricsRecorder, RequestMetric } from '../ports/metrics-recorder.port';
import { Clock } from '../ports/support.port';
import { UserDirectory, UserRecord } from '../ports/user-directory.port';
import {
  GenerateUserReportUseCase,
  ReportConfig,
} from './generate-user-report.use-case';

const config: ReportConfig = {
  maxTokens: 512,
  model: 'claude-test',
  maxUsers: 2,
  costRates: { inputPerMillionUsd: 5, outputPerMillionUsd: 25 },
};

function makeDeps(users: UserRecord[]) {
  const directory: UserDirectory = { listUsers: jest.fn().mockResolvedValue(users) };
  const completion: LlmCompletion = {
    text: 'There are 2 users, 1 active.',
    model: 'claude-test',
    stopReason: 'end_turn',
    usage: {
      inputTokens: 80,
      outputTokens: 15,
      cacheReadInputTokens: 0,
      cacheCreationInputTokens: 0,
    },
  };
  const llm: LlmClient = { complete: jest.fn().mockResolvedValue(completion) };
  const recorded: RequestMetric[] = [];
  const metrics: MetricsRecorder = {
    record: (m) => recorded.push(m),
    snapshot: jest.fn(),
  };
  let t = 0;
  const clock: Clock = { now: () => (t += 100) };
  const logger: LoggerPort = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { directory, llm, metrics, recorded, clock, logger };
}

describe('GenerateUserReportUseCase', () => {
  const users: UserRecord[] = [
    { id: '1', name: 'Ann', email: 'a@x.io', active: true },
    { id: '2', name: 'Bob', email: 'b@x.io', active: false },
  ];

  it('fetches users, builds a report and reports metrics', async () => {
    const d = makeDeps(users);
    const uc = new GenerateUserReportUseCase(
      d.directory, d.llm, d.metrics, d.clock, d.logger, config,
    );

    const result = await uc.execute({
      request: 'summary',
      caller: { bearerToken: 'tok', traceId: 't1' },
    });

    expect(d.directory.listUsers).toHaveBeenCalledWith({
      bearerToken: 'tok',
      traceId: 't1',
    });
    expect(result.answer).toContain('2 users');
    expect(result.sources).toHaveLength(2);
    expect(result.evaluation.latencyMs).toBe(100);
    expect(d.recorded[0].operation).toBe('report');
    expect(d.recorded[0].grounded).toBe(true);
    // The user records are injected into the prompt.
    const arg = (d.llm.complete as jest.Mock).mock.calls[0][0];
    expect(arg.messages[0].content).toContain('Ann');
  });

  it('caps the number of users fed to the model', async () => {
    const many: UserRecord[] = [
      ...users,
      { id: '3', name: 'Cid', email: 'c@x.io', active: true },
    ];
    const d = makeDeps(many);
    const uc = new GenerateUserReportUseCase(
      d.directory, d.llm, d.metrics, d.clock, d.logger, config,
    );
    const result = await uc.execute({
      caller: { bearerToken: 'tok', traceId: null },
    });
    // maxUsers = 2, so only 2 sources appear.
    expect(result.sources).toHaveLength(2);
  });
});
