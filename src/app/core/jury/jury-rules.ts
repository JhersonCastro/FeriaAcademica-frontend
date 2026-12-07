import { JuryWorkDto, JuryWorksDto } from '../models/jury';

export const MIN_SCORE = 1;
export const MAX_SCORE = 10;

/** The values a jury member can pick: 1 to 10. */
export const SCORES: readonly number[] = Array.from(
  { length: MAX_SCORE - MIN_SCORE + 1 },
  (_, index) => MIN_SCORE + index,
);

/** Why a work gets no score from this person, or `null` when it can be scored. */
export type NoScoreReason = 'own' | 'reviewer';

export function noScoreReason(
  work: Pick<JuryWorkDto, 'isOwnWork' | 'isReviewer'>,
): NoScoreReason | null {
  if (work.isOwnWork) {
    return 'own';
  }
  return work.isReviewer ? 'reviewer' : null;
}

/**
 * Where the evaluation of the fair stands for the jury:
 * - `open`: scores can be given and changed.
 * - `before`: the Evaluation stage has not started.
 * - `after`: the Evaluation stage ended.
 * - `closed`: inside the dates, but the fair is closed (or not published): scoring stopped.
 * - `undated`: the fair has no Evaluation dates and is not closed yet; it opens when it closes.
 */
export type EvaluationPhase = 'open' | 'before' | 'after' | 'closed' | 'undated';

export function evaluationPhase(
  data: Pick<JuryWorksDto, 'canScore' | 'evaluationStart' | 'evaluationEnd'>,
  now: Date = new Date(),
): EvaluationPhase {
  if (data.canScore) {
    return 'open';
  }
  const { evaluationStart: start, evaluationEnd: end } = data;
  if (!start || !end) {
    return 'undated';
  }
  if (now.getTime() < new Date(start).getTime()) {
    return 'before';
  }
  return now.getTime() >= new Date(end).getTime() ? 'after' : 'closed';
}

/** How the chip of a work reads: the saved score, a change not saved yet, or nothing yet. */
export type ScoreStatus = 'saved' | 'unsaved' | 'none';

export function scoreStatus(saved: number | null, draft: number | null | undefined): ScoreStatus {
  if (draft !== null && draft !== undefined && draft !== saved) {
    return 'unsaved';
  }
  return saved === null ? 'none' : 'saved';
}
