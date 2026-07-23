import { EmbeddingModel } from '../ports/embedding-model.port';
import { LlmClient, LlmCompletion } from '../ports/llm-client.port';
import { LoggerPort } from '../ports/logger.port';
import { MetricsRecorder, RequestMetric } from '../ports/metrics-recorder.port';
import { Clock } from '../ports/support.port';
import { VectorMatch, VectorStore } from '../ports/vector-store.port';
import { InvalidQueryError } from '../../domain/errors/domain-error';
import { QueryAgentUseCase, QueryConfig } from './query-agent.use-case';

const config: QueryConfig = {
  topK: 3,
  minScore: 0.3,
  maxContextChars: 1000,
  maxTokens: 512,
  maxQueryChars: 100,
  model: 'claude-test',
  costRates: { inputPerMillionUsd: 5, outputPerMillionUsd: 25 },
};

function makeDeps(overrides?: {
  matches?: VectorMatch[];
  completion?: Partial<LlmCompletion>;
}) {
  const embeddings: EmbeddingModel = {
    embed: jest.fn().mockResolvedValue([[0.1, 0.2, 0.3]]),
    dimension: () => 3,
    name: () => 'fake-embed',
  };
  const vectors: VectorStore = {
    ensureCollection: jest.fn(),
    upsert: jest.fn(),
    search: jest.fn().mockResolvedValue(
      overrides?.matches ?? [
        { id: 'a', score: 0.9, payload: { text: 'Alpha fact.', source: 'kb' } },
        { id: 'b', score: 0.1, payload: { text: 'Irrelevant.', source: 'kb' } },
      ],
    ),
  };
  const completion: LlmCompletion = {
    text: 'Grounded answer [1].',
    model: 'claude-test',
    stopReason: 'end_turn',
    usage: {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadInputTokens: 0,
      cacheCreationInputTokens: 0,
    },
    ...overrides?.completion,
  };
  const llm: LlmClient = { complete: jest.fn().mockResolvedValue(completion) };
  const recorded: RequestMetric[] = [];
  const metrics: MetricsRecorder = {
    record: (m) => recorded.push(m),
    snapshot: jest.fn(),
  };
  let t = 1000;
  const clock: Clock = { now: () => (t += 50) };
  const logger: LoggerPort = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { embeddings, vectors, llm, metrics, recorded, clock, logger };
}

describe('QueryAgentUseCase', () => {
  it('runs the full RAG pipeline and returns answer, sources and evaluation', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );

    const result = await uc.execute({ query: 'tell me about alpha' });

    expect(d.embeddings.embed).toHaveBeenCalledWith(['tell me about alpha']);
    expect(result.answer).toBe('Grounded answer [1].');
    // Only the relevant chunk (score >= 0.3) is cited.
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].id).toBe('a');
    expect(result.sources[0].score).toBe(0.9);
    expect(result.evaluation.latencyMs).toBeGreaterThan(0);
    expect(result.evaluation.quality.grounded).toBe(true);
    expect(result.evaluation.cost.totalCostUsd).toBeGreaterThan(0);
  });

  it('records a metric for the query', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );
    await uc.execute({ query: 'q' });
    expect(d.recorded).toHaveLength(1);
    expect(d.recorded[0].operation).toBe('query');
    expect(d.recorded[0].inputTokens).toBe(100);
  });

  it('passes the retrieved context into the prompt sent to the model', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );
    await uc.execute({ query: 'q' });
    const arg = (d.llm.complete as jest.Mock).mock.calls[0][0];
    expect(arg.messages[0].content).toContain('Alpha fact.');
    expect(arg.maxTokens).toBe(512);
  });

  it('rejects an empty query', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );
    await expect(uc.execute({ query: '   ' })).rejects.toThrow(InvalidQueryError);
  });

  it('rejects an oversized query', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );
    await expect(uc.execute({ query: 'x'.repeat(101) })).rejects.toThrow(
      InvalidQueryError,
    );
  });

  it('clamps a requested topK to the configured maximum', async () => {
    const d = makeDeps();
    const uc = new QueryAgentUseCase(
      d.embeddings, d.vectors, d.llm, d.metrics, d.clock, d.logger, config,
    );
    await uc.execute({ query: 'q', topK: 999 });
    expect(d.vectors.search).toHaveBeenCalledWith(expect.anything(), 3);
  });
});
