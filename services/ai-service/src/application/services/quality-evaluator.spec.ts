import { evaluateQuality } from './quality-evaluator';

describe('evaluateQuality', () => {
  it('passes a grounded answer that cites a source', () => {
    const r = evaluateQuality({
      answer: 'Refunds are allowed within 30 days [1].',
      contextCount: 2,
    });
    expect(r.passed).toBe(true);
    expect(r.grounded).toBe(true);
    expect(r.refused).toBe(false);
    expect(r.reasons).toHaveLength(0);
  });

  it('fails an empty answer', () => {
    const r = evaluateQuality({ answer: '   ', contextCount: 1 });
    expect(r.passed).toBe(false);
    expect(r.reasons).toContain('answer is empty');
  });

  it('flags an answer that ignores available context without citing', () => {
    const r = evaluateQuality({
      answer: 'The capital of France is Paris.',
      contextCount: 3,
    });
    expect(r.grounded).toBe(false);
    expect(r.passed).toBe(false);
    expect(r.reasons[0]).toMatch(/does not cite/);
  });

  it('treats a well-formed refusal as passing', () => {
    const r = evaluateQuality({
      answer: "I don't have enough information in the knowledge base to answer that.",
      contextCount: 0,
    });
    expect(r.refused).toBe(true);
    expect(r.passed).toBe(true);
  });

  it('flags answering when no context was available and no refusal issued', () => {
    const r = evaluateQuality({
      answer: 'Some confident but unsupported claim.',
      contextCount: 0,
    });
    expect(r.passed).toBe(false);
    expect(r.reasons).toContain(
      'no context was available but the model did not decline',
    );
  });

  describe('report mode (requireCitation: false)', () => {
    it('passes a non-empty report over a non-empty dataset without [n] citations', () => {
      const r = evaluateQuality({
        answer: 'There are 2 users, 1 active.',
        contextCount: 2,
        requireCitation: false,
        refusalMarker: 'The available records cannot answer that request.',
      });
      expect(r.grounded).toBe(true);
      expect(r.passed).toBe(true);
      expect(r.reasons).toHaveLength(0);
    });

    it('recognises the exact report refusal phrase', () => {
      const r = evaluateQuality({
        answer: 'The available records cannot answer that request.',
        contextCount: 0,
        requireCitation: false,
        refusalMarker: 'The available records cannot answer that request.',
      });
      expect(r.refused).toBe(true);
      expect(r.passed).toBe(true);
    });
  });
});
