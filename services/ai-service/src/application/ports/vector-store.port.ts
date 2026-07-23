/** A point to upsert into the vector store. */
export interface VectorPoint {
  id: string;
  vector: number[];
  payload: {
    text: string;
    source: string;
    position: number;
    [key: string]: unknown;
  };
}

/** A search hit returned by the vector store. */
export interface VectorMatch {
  id: string;
  score: number;
  payload: {
    text: string;
    source: string;
    [key: string]: unknown;
  };
}

/**
 * Abstraction over the vector database (Qdrant). Defined in the application
 * layer; infrastructure implements it (dependency inversion). Keeps Qdrant's
 * client out of the use cases so they remain testable with an in-memory fake.
 */
export interface VectorStore {
  /** Idempotently create the collection with the given vector dimension. */
  ensureCollection(dimension: number): Promise<void>;

  /** Insert or overwrite a batch of points. */
  upsert(points: VectorPoint[]): Promise<void>;

  /** Nearest-neighbour search returning up to `topK` hits, most similar first. */
  search(vector: number[], topK: number): Promise<VectorMatch[]>;
}
