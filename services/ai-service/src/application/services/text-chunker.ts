/**
 * Splits a document into overlapping, word-bounded chunks for embedding. Pure
 * function — no framework, no I/O — so it is trivially unit-tested.
 *
 * Rationale: chunking bounds the tokens each vector represents (better recall
 * precision) and the overlap preserves context that would otherwise be cut at a
 * boundary. Splitting on whitespace keeps words intact.
 */
export interface ChunkerOptions {
  /** Target maximum characters per chunk. */
  chunkSize: number;
  /** Characters of overlap carried from the end of one chunk into the next. */
  overlap: number;
}

export function chunkText(text: string, options: ChunkerOptions): string[] {
  const chunkSize = Math.max(1, Math.floor(options.chunkSize));
  const overlap = Math.max(0, Math.min(Math.floor(options.overlap), chunkSize - 1));

  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length === 0) {
    return [];
  }
  if (normalized.length <= chunkSize) {
    return [normalized];
  }

  const words = normalized.split(' ');
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (candidate.length > chunkSize && current.length > 0) {
      chunks.push(current);
      current = overlap > 0 ? `${tail(current, overlap)} ${word}`.trim() : word;
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/** Returns the last `n` characters snapped to a word boundary. */
function tail(text: string, n: number): string {
  if (text.length <= n) {
    return text;
  }
  const slice = text.slice(text.length - n);
  const spaceIdx = slice.indexOf(' ');
  return spaceIdx === -1 ? slice : slice.slice(spaceIdx + 1);
}
