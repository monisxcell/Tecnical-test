import { InvalidDocumentError } from '../errors/domain-error';
import { DocumentChunk } from './document-chunk';

describe('DocumentChunk', () => {
  it('creates a trimmed, validated chunk', () => {
    const chunk = DocumentChunk.create({
      id: 'c1',
      text: '  hello  ',
      source: '  guide.md ',
      position: 0,
    });
    expect(chunk.text).toBe('hello');
    expect(chunk.source).toBe('guide.md');
    expect(chunk.position).toBe(0);
  });

  it('defaults an empty source to "unknown"', () => {
    const chunk = DocumentChunk.create({ id: 'c1', text: 'x', source: '', position: 1 });
    expect(chunk.source).toBe('unknown');
  });

  it('rejects empty text', () => {
    expect(() =>
      DocumentChunk.create({ id: 'c1', text: '   ', source: 's', position: 0 }),
    ).toThrow(InvalidDocumentError);
  });

  it('rejects oversized text', () => {
    expect(() =>
      DocumentChunk.create({
        id: 'c1',
        text: 'a'.repeat(5000),
        source: 's',
        position: 0,
      }),
    ).toThrow(InvalidDocumentError);
  });

  it('rejects a missing id and a negative position', () => {
    expect(() =>
      DocumentChunk.create({ id: '', text: 'x', source: 's', position: 0 }),
    ).toThrow(InvalidDocumentError);
    expect(() =>
      DocumentChunk.create({ id: 'c1', text: 'x', source: 's', position: -1 }),
    ).toThrow(InvalidDocumentError);
  });
});
