/** Transport-agnostic view returned by the RAG use cases. */
export interface SourceView {
  index: number;
  source: string;
  id: string;
  score?: number;
}

export interface EvaluationView {
  /** End-to-end wall-clock latency of the request, in milliseconds. */
  latencyMs: number;
  model: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens: number;
    cacheCreationInputTokens: number;
    totalTokens: number;
  };
  cost: {
    inputCostUsd: number;
    outputCostUsd: number;
    totalCostUsd: number;
  };
  quality: {
    passed: boolean;
    grounded: boolean;
    refused: boolean;
    answerLength: number;
    reasons: string[];
  };
}

export interface RagAnswerView {
  answer: string;
  sources: SourceView[];
  evaluation: EvaluationView;
}

export interface IngestResultView {
  documents: number;
  chunks: number;
  collection: string;
  embeddingModel: string;
  dimension: number;
}
