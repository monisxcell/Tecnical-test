import { InvalidDocumentError } from '../errors/domain-error';

/** Upper bound on a single chunk's characters, guarding oversized payloads. */
const MAX_CHUNK_CHARS = 4000;

/**
 * A unit of indexable knowledge: a contiguous slice of a source document that
 * gets embedded and stored as one vector in Qdrant. Value object — validated on
 * construction and immutable thereafter. Pure domain, no framework imports.
 */
export class DocumentChunk {
  private constructor(
    readonly id: string,
    readonly text: string,
    readonly source: string,
    /** Zero-based index of this chunk within its source document. */
    readonly position: number,
  ) {}

  static create(params: {
    id: string;
    text: string;
    source: string;
    position: number;
  }): DocumentChunk {
    const text = params.text?.trim() ?? '';
    if (text.length === 0) {
      throw new InvalidDocumentError('chunk text is empty');
    }
    if (text.length > MAX_CHUNK_CHARS) {
      throw new InvalidDocumentError(
        `chunk text exceeds ${MAX_CHUNK_CHARS} characters`,
      );
    }
    if (!params.id) {
      throw new InvalidDocumentError('chunk id is required');
    }
    if (params.position < 0 || !Number.isInteger(params.position)) {
      throw new InvalidDocumentError('chunk position must be a non-negative integer');
    }
    return new DocumentChunk(
      params.id,
      text,
      params.source?.trim() || 'unknown',
      params.position,
    );
  }
}
