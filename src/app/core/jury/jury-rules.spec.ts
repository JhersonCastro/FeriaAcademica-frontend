import {
  MAX_SCORE,
  MIN_SCORE,
  SCORES,
  evaluationPhase,
  noScoreReason,
  scoreStatus,
} from './jury-rules';

const START = '2026-12-06T13:00:00Z';
const END = '2026-12-21T13:00:00Z';

function at(iso: string): Date {
  return new Date(iso);
}

describe('jury rules', () => {
  it('offers the integers from 1 to 10', () => {
    expect(MIN_SCORE).toBe(1);
    expect(MAX_SCORE).toBe(10);
    expect(SCORES).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  describe('noScoreReason', () => {
    it('is null for a work somebody else wrote and the person did not review', () => {
      expect(noScoreReason({ isOwnWork: false, isReviewer: false })).toBeNull();
      expect(noScoreReason({ isOwnWork: false })).toBeNull();
    });

    it('tells apart the own work and the reviewed one', () => {
      expect(noScoreReason({ isOwnWork: true, isReviewer: false })).toBe('own');
      expect(noScoreReason({ isOwnWork: false, isReviewer: true })).toBe('reviewer');
    });

    it('reports the own work first when both apply', () => {
      expect(noScoreReason({ isOwnWork: true, isReviewer: true })).toBe('own');
    });
  });

  describe('evaluationPhase', () => {
    const dates = { evaluationStart: START, evaluationEnd: END };

    it('is open whenever the backend says it can score', () => {
      expect(evaluationPhase({ canScore: true, ...dates }, at('2026-12-10T00:00:00Z'))).toBe(
        'open',
      );
      expect(evaluationPhase({ canScore: true, evaluationStart: null, evaluationEnd: null })).toBe(
        'open',
      );
    });

    it('is before the stage starts', () => {
      expect(evaluationPhase({ canScore: false, ...dates }, at('2026-12-01T00:00:00Z'))).toBe(
        'before',
      );
    });

    it('is after the stage ends, the end instant included', () => {
      expect(evaluationPhase({ canScore: false, ...dates }, at('2026-12-21T13:00:00Z'))).toBe(
        'after',
      );
      expect(evaluationPhase({ canScore: false, ...dates }, at('2026-12-30T00:00:00Z'))).toBe(
        'after',
      );
    });

    it('is closed when the dates are running but the backend still refuses (fair closed)', () => {
      expect(evaluationPhase({ canScore: false, ...dates }, at('2026-12-10T00:00:00Z'))).toBe(
        'closed',
      );
    });

    it('is undated for a fair without evaluation dates that has not closed yet', () => {
      expect(evaluationPhase({ canScore: false, evaluationStart: null, evaluationEnd: null })).toBe(
        'undated',
      );
    });
  });

  describe('scoreStatus', () => {
    it('is none without a saved score or a choice', () => {
      expect(scoreStatus(null, undefined)).toBe('none');
    });

    it('is saved when the saved score is what is picked', () => {
      expect(scoreStatus(8, undefined)).toBe('saved');
      expect(scoreStatus(8, 8)).toBe('saved');
    });

    it('is unsaved when the choice differs from the saved score or there is none saved', () => {
      expect(scoreStatus(8, 6)).toBe('unsaved');
      expect(scoreStatus(null, 6)).toBe('unsaved');
    });
  });
});
