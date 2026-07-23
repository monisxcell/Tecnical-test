import { DocumentChunk } from '../../domain/knowledge/document-chunk';
import { InvalidDocumentError } from '../../domain/errors/domain-error';
import { IngestResultView } from '../dto/rag-answer.view';
import { EmbeddingModel } from '../ports/embedding-model.port';
import { IdGenerator } from '../ports/support.port';
import { LoggerPort } from '../ports/logger.port';
import { VectorPoint, VectorStore } from '../ports/vector-store.port';
import { chunkText } from '../services/text-chunker';

export interface IngestDocumentInput {
  id?: string;
  text: string;
  source?: string;
}

export interface IngestConfig {
  collection: string;
  chunkSize: number;
  chunkOverlap: number;
  /** Max documents accepted in a single ingest call (anti-DoS). */
  maxDocuments: number;
  /** Hard cap on total chunks across all documents in one call (anti-DoS). */
  maxChunksPerRequest: number;
}

/**
 * Embedding pipeline: documents -> chunks -> embeddings -> Qdrant.
 *
 * 1. Validate and split each document into overlapping chunks (bounded size).
 * 2. Build immutable {@link DocumentChunk} value objects (domain validation).
 * 3. Embed all chunks in a single batch with the local model.
 * 4. Ensure the collection exists with the model's dimension, then upsert.
 */
export class IngestDocumentsUseCase {
  constructor(
    private readonly embeddings: EmbeddingModel,
    private readonly vectors: VectorStore,
    private readonly ids: IdGenerator,
    private readonly logger: LoggerPort,
    private readonly config: IngestConfig,
  ) {}

  async execute(documents: IngestDocumentInput[]): Promise<IngestResultView> {
    if (!Array.isArray(documents) || documents.length === 0) {
      throw new InvalidDocumentError('at least one document is required');
    }
    if (documents.length > this.config.maxDocuments) {
      throw new InvalidDocumentError(
        `too many documents (max ${this.config.maxDocuments})`,
      );
    }

    const chunks: DocumentChunk[] = [];
    for (const doc of documents) {
      const source = doc.source?.trim() || doc.id?.trim() || 'inline';
      const pieces = chunkText(doc.text ?? '', {
        chunkSize: this.config.chunkSize,
        overlap: this.config.chunkOverlap,
      });
      if (pieces.length === 0) {
        throw new InvalidDocumentError(`document "${source}" has no textual content`);
      }
      pieces.forEach((text, position) => {
        chunks.push(
          DocumentChunk.create({
            id: this.ids.uuid(),
            text,
            source,
            position,
          }),
        );
      });
      // Enforce the aggregate cap as we go, so a single huge document cannot
      // flood the embedding pipeline (which runs on the event loop).
      if (chunks.length > this.config.maxChunksPerRequest) {
        throw new InvalidDocumentError(
          `too many chunks (max ${this.config.maxChunksPerRequest}); ` +
            'split the request into smaller batches',
        );
      }
    }

    const vectors = await this.embeddings.embed(chunks.map((c) => c.text));
    if (vectors.length !== chunks.length) {
      throw new InvalidDocumentError('embedding count does not match chunk count');
    }

    await this.vectors.ensureCollection(this.embeddings.dimension());

    const points: VectorPoint[] = chunks.map((chunk, i) => ({
      id: chunk.id,
      vector: vectors[i],
      payload: {
        text: chunk.text,
        source: chunk.source,
        position: chunk.position,
      },
    }));
    await this.vectors.upsert(points);

    this.logger.info('documents ingested', {
      documents: documents.length,
      chunks: chunks.length,
      collection: this.config.collection,
    });

    return {
      documents: documents.length,
      chunks: chunks.length,
      collection: this.config.collection,
      embeddingModel: this.embeddings.name(),
      dimension: this.embeddings.dimension(),
    };
  }
}
