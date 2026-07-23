/**
 * Lightweight, heuristic quality check on a generated answer. This is not a
 * model-graded evaluation; it is a cheap guardrail that flags obviously bad
 * responses (empty, ungrounded, or an explicit "no information" reply) so the
 * caller and the logs can react. Pure function — deterministic and unit tested.
 */
export interface QualityInput {
  answer: string;
  /** Number of context sources that were supplied to the model. */
  contextCount: number;
  /** Marker the system prompt instructs the model to emit when it cannot answer. */
  refusalMarker?: string;
  /**
   * Whether the flow mandates inline `[n]` citations (RAG Q&A). Reports do not
   * cite per-source, so grounding is judged by a non-empty answer over a
   * non-empty dataset instead. Defaults to true.
   */
  requireCitation?: boolean;
}

export interface QualityResult {
  /** Overall pass/fail. */
  passed: boolean;
  /** The answer is grounded (cites a source, or is non-empty over data). */
  grounded: boolean;
  /** The model explicitly declined for lack of information. */
  refused: boolean;
  answerLength: number;
  reasons: string[];
}

const DEFAULT_REFUSAL =
  "I don't have enough information in the knowledge base to answer that.";

export function evaluateQuality(input: QualityInput): QualityResult {
  const answer = (input.answer ?? '').trim();
  const requireCitation = input.requireCitation ?? true;
  const reasons: string[] = [];

  const refusalMarker = (input.refusalMarker ?? DEFAULT_REFUSAL).toLowerCase();
  const refused =
    answer.length > 0 && answer.toLowerCase().includes(refusalMarker);

  // In citation mode, grounding means an inline [n] reference; otherwise a
  // non-empty answer over a non-empty dataset counts as grounded.
  const cites = /\[\d+\]/.test(answer);
  const grounded = requireCitation
    ? cites
    : answer.length > 0 && input.contextCount > 0;

  if (answer.length === 0) {
    reasons.push('answer is empty');
  }
  if (requireCitation && input.contextCount > 0 && !cites && !refused) {
    reasons.push('answer does not cite any source despite available context');
  }
  if (input.contextCount === 0 && !refused) {
    reasons.push('no context was available but the model did not decline');
  }

  // A well-formed refusal is an acceptable outcome, not a failure. Otherwise a
  // passing answer must be non-empty and grounded in the supplied context.
  const passed =
    answer.length > 0 && (refused || (grounded && input.contextCount > 0));

  return {
    passed,
    grounded,
    refused,
    answerLength: answer.length,
    reasons,
  };
}
