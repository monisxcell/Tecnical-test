/**
 * Turns text into dense vectors using a LOCAL / open model (no external API
 * key). Running embeddings in-process avoids the cost and latency of a second
 * provider and keeps knowledge data local (architecture doc 2.6).
 */
export interface EmbeddingModel {
  /**
   * Embeds a batch of texts. The returned vectors preserve input order and all
   * share the same dimensionality as {@link dimension}.
   */
  embed(texts: string[]): Promise<number[][]>;

  /** Vector dimensionality; must match the Qdrant collection's configuration. */
  dimension(): number;

  /** Model identifier, surfaced for observability. */
  name(): string;
}
