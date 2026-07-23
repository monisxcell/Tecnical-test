import { chunkText } from './text-chunker';

describe('chunkText', () => {
  it('returns an empty array for blank input', () => {
    expect(chunkText('   ', { chunkSize: 100, overlap: 10 })).toEqual([]);
    expect(chunkText('', { chunkSize: 100, overlap: 10 })).toEqual([]);
  });

  it('returns a single normalised chunk when text fits', () => {
    const out = chunkText('hello   world', { chunkSize: 100, overlap: 10 });
    expect(out).toEqual(['hello world']);
  });

  it('splits long text into multiple word-bounded chunks', () => {
    const text = Array.from({ length: 50 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkText(text, { chunkSize: 40, overlap: 10 });
    expect(chunks.length).toBeGreaterThan(1);
    // No chunk exceeds the target size by more than one word boundary.
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(50);
      // Words stay intact: every token matches the original word pattern.
      for (const token of c.split(' ')) {
        expect(token).toMatch(/^word\d+$/);
      }
    }
  });

  it('carries overlap between consecutive chunks', () => {
    const text = 'alpha beta gamma delta epsilon zeta eta theta iota kappa';
    const chunks = chunkText(text, { chunkSize: 20, overlap: 8 });
    expect(chunks.length).toBeGreaterThan(1);
    // The tail of chunk n should reappear at the head of chunk n+1.
    const firstWords = chunks[1].split(' ');
    expect(chunks[0]).toContain(firstWords[0]);
  });

  it('clamps overlap smaller than the chunk size', () => {
    const chunks = chunkText('one two three four five six', {
      chunkSize: 10,
      overlap: 999,
    });
    expect(chunks.length).toBeGreaterThan(0);
  });
});
