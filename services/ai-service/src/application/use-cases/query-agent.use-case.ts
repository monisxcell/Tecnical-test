import { InvalidQueryError } from '../../domain/errors/domain-error';
import { RetrievedChunk } from '../../domain/rag/retrieved-chunk';
import { EvaluationView, RagAnswerView } from '../dto/rag-answer.view';
import { EmbeddingModel } from '../ports/embedding-model.port';
import { LlmClient } from '../ports/llm-client.port';
import { LoggerPort } from '../ports/logger.port';
import { MetricsRecorder } from '../ports/metrics-recorder.port';
import { Clock } from '../ports/support.port';
import { VectorStore } from '../ports/vector-store.port';
import { CostRates, estimateCost } from '../services/cost-estimator';
import { RAG_REFUSAL, buildRagPrompt } from '../services/prompt-builder';
import { evaluateQuality } from '../services/quality-evaluator';

export interface QueryConfig {
  topK: number;
  minScore: number;
  maxContextChars: number;
  maxTokens: number;
  maxQueryChars: number;
  model: string;
  costRates: CostRates;
}

export interface QueryInput {
  query: string;
  topK?: number;
  traceId?: string | null;
}

/**
 * RAG query orchestration (architecture doc 2.6):
 *   embed(query) -> Qdrant search(top-k) -> filter by min score
 *   -> build grounded prompt -> Claude -> evaluate (latency, tokens, cost, quality).
 *
 * The latency clock spans the whole retrieve+generate path so the reported
 * number reflects the user-perceived response time.
 */
export class QueryAgentUseCase {
  constructor(
    private readonly embeddings: EmbeddingModel,
    private readonly vectors: VectorStore,
    private readonly llm: LlmClient,
    private readonly metrics: MetricsRecorder,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
    private readonly config: QueryConfig,
  ) {}

  async execute(input: QueryInput): Promise<RagAnswerView> {
    const query = (input.query ?? '').trim();
    if (query.length === 0) {
      throw new InvalidQueryError('query must not be empty');
    }
    if (query.length > this.config.maxQueryChars) {
      throw new InvalidQueryError(
        `query exceeds ${this.config.maxQueryChars} characters`,
      );
    }

    const startedAt = this.clock.now();
    const topK = this.clampTopK(input.topK);

    const [queryVector] = await this.embeddings.embed([query]);
    const matches = await this.vectors.search(queryVector, topK);

    const chunks = matches
      .map((m) => new RetrievedChunk(m.id, m.payload.text, m.payload.source, m.score))
      .filter((c) => c.isRelevant(this.config.minScore))
      // Do not rely on Qdrant's implicit ordering: sort by relevance ourselves
      // so the prompt builder spends the context budget on the best chunks.
      .sort((a, b) => b.score - a.score);

    const prompt = buildRagPrompt({
      query,
      chunks,
      maxContextChars: this.config.maxContextChars,
    });

    const completion = await this.llm.complete({
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: this.config.maxTokens,
    });

    const latencyMs = this.clock.now() - startedAt;
    const quality = evaluateQuality({
      answer: completion.text,
      contextCount: prompt.citedSources.length,
      requireCitation: true,
      refusalMarker: RAG_REFUSAL,
    });
    const cost = estimateCost(completion.usage, this.config.costRates);

    const evaluation: EvaluationView = {
      latencyMs,
      model: completion.model,
      usage: {
        inputTokens: completion.usage.inputTokens,
        outputTokens: completion.usage.outputTokens,
        cachedInputTokens: completion.usage.cacheReadInputTokens,
        cacheCreationInputTokens: completion.usage.cacheCreationInputTokens,
        totalTokens: cost.totalTokens,
      },
      cost: {
        inputCostUsd: cost.inputCostUsd,
        outputCostUsd: cost.outputCostUsd,
        totalCostUsd: cost.totalCostUsd,
      },
      quality,
    };

    this.metrics.record({
      operation: 'query',
      latencyMs,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: cost.totalCostUsd,
      model: completion.model,
      grounded: quality.grounded,
    });

    this.logger.info('rag query answered', {
      traceId: input.traceId ?? null,
      retrieved: matches.length,
      used: prompt.citedSources.length,
      latencyMs,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: cost.totalCostUsd,
      qualityPassed: quality.passed,
    });

    return {
      answer: completion.text,
      sources: prompt.citedSources.map((s) => {
        const match = chunks.find((c) => c.id === s.id);
        return { ...s, score: match?.score };
      }),
      evaluation,
    };
  }

  private clampTopK(requested?: number): number {
    if (!requested || !Number.isFinite(requested) || requested <= 0) {
      return this.config.topK;
    }
    return Math.min(Math.floor(requested), this.config.topK);
  }
}
