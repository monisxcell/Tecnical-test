import { RetrievedChunk } from './retrieved-chunk';

describe('RetrievedChunk', () => {
  it('reports relevance against a minimum score', () => {
    const chunk = new RetrievedChunk('id', 'text', 'src', 0.42);
    expect(chunk.isRelevant(0.3)).toBe(true);
    expect(chunk.isRelevant(0.5)).toBe(false);
    expect(chunk.isRelevant(0.42)).toBe(true);
  });
});
