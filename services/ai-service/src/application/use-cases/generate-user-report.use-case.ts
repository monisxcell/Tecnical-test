import { EvaluationView, RagAnswerView } from '../dto/rag-answer.view';
import { LlmClient } from '../ports/llm-client.port';
import { LoggerPort } from '../ports/logger.port';
import { MetricsRecorder } from '../ports/metrics-recorder.port';
import { Clock } from '../ports/support.port';
import { CallerContext, UserDirectory } from '../ports/user-directory.port';
import { CostRates, estimateCost } from '../services/cost-estimator';
import { REPORT_REFUSAL, buildUserReportPrompt } from '../services/prompt-builder';
import { evaluateQuality } from '../services/quality-evaluator';

export interface ReportConfig {
  maxTokens: number;
  model: string;
  costRates: CostRates;
  /** Cap on how many user records are fed to the model (token budget). */
  maxUsers: number;
}

export interface ReportInput {
  request?: string;
  caller: CallerContext;
}

/**
 * Integration with user-service (architecture doc 3.1, synchronous REST). The
 * agent pulls live user records over REST — propagating the caller's JWT so
 * user-service enforces its own authorization — injects them as grounded
 * context, and asks Claude to produce a factual report. Latency and token cost
 * are measured exactly as in the RAG query path.
 *
 * Direct context injection (rather than vector retrieval) is deliberate: the
 * user roster is a small, bounded, freshness-critical dataset, so embedding +
 * ANN search would add staleness and cost with no recall benefit.
 */
export class GenerateUserReportUseCase {
  constructor(
    private readonly users: UserDirectory,
    private readonly llm: LlmClient,
    private readonly metrics: MetricsRecorder,
    private readonly clock: Clock,
    private readonly logger: LoggerPort,
    private readonly config: ReportConfig,
  ) {}

  async execute(input: ReportInput): Promise<RagAnswerView> {
    const startedAt = this.clock.now();

    const allUsers = await this.users.listUsers(input.caller);
    const users = allUsers.slice(0, this.config.maxUsers);

    const prompt = buildUserReportPrompt({
      request: input.request ?? '',
      users,
    });

    const completion = await this.llm.complete({
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: this.config.maxTokens,
    });

    const latencyMs = this.clock.now() - startedAt;
    const quality = evaluateQuality({
      answer: completion.text,
      contextCount: users.length,
      // The report prompt does not mandate [n] citations; grounding is judged by
      // a non-empty answer over a non-empty dataset. The refusal marker matches
      // the exact phrase the report system prompt instructs the model to emit.
      requireCitation: false,
      refusalMarker: REPORT_REFUSAL,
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
      operation: 'report',
      latencyMs,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: cost.totalCostUsd,
      model: completion.model,
      grounded: quality.grounded,
    });

    this.logger.info('user report generated', {
      traceId: input.caller.traceId,
      users: users.length,
      latencyMs,
      inputTokens: completion.usage.inputTokens,
      outputTokens: completion.usage.outputTokens,
      costUsd: cost.totalCostUsd,
    });

    return {
      answer: completion.text,
      sources: prompt.citedSources,
      evaluation,
    };
  }
}
