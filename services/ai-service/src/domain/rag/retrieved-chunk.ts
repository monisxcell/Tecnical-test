/**
 * A chunk returned by the vector store for a query, together with its similarity
 * score. Immutable value object consumed by the prompt builder and the quality
 * evaluator. Pure domain, no framework imports.
 */
export class RetrievedChunk {
  constructor(
    readonly id: string,
    readonly text: string,
    readonly source: string,
    /** Cosine similarity in [0, 1]; higher is more relevant. */
    readonly score: number,
  ) {}

  /** True when the chunk clears the configured relevance floor. */
  isRelevant(minScore: number): boolean {
    return this.score >= minScore;
  }
}
