import { RankedWork } from '../models/dashboard';
import {
  attendancePercent,
  formatScore,
  openTexts,
  questionKind,
  rankingRow,
  scaleBars,
  yesNoBars,
} from './dashboard-rules';

function ranked(overrides: Partial<RankedWork> = {}): RankedWork {
  return {
    workId: 'w1',
    title: 'Plataforma de aire',
    authorName: 'Laura Gómez',
    position: 1,
    juryScore: 9,
    attendeeScore: 9.12,
    finalScore: 9.04,
    juryCount: 3,
    attendeeCount: 42,
    ...overrides,
  };
}

describe('dashboard rules', () => {
  describe('formatScore', () => {
    it('uses a decimal comma and the decimals asked for', () => {
      expect(formatScore(9.04, 2)).toBe('9,04');
      expect(formatScore(9, 1)).toBe('9,0');
      expect(formatScore(8.666, 1)).toBe('8,7');
      expect(formatScore(10, 2)).toBe('10,00');
    });
  });

  describe('attendancePercent', () => {
    it('is the whole percentage of those who registered', () => {
      expect(attendancePercent(131, 184)).toBe(71);
      expect(attendancePercent(2, 2)).toBe(100);
      expect(attendancePercent(0, 10)).toBe(0);
    });

    it('is null when nobody registered, instead of a division by zero', () => {
      expect(attendancePercent(0, 0)).toBeNull();
    });
  });

  describe('rankingRow', () => {
    it('writes the average and how many people gave it', () => {
      expect(rankingRow(ranked())).toEqual({
        workId: 'w1',
        title: 'Plataforma de aire',
        authorName: 'Laura Gómez',
        position: '1',
        jury: '9,0 (3)',
        attendees: '9,1 (42)',
        final: '9,04',
      });
    });

    it('shows a dash for the part nobody gave, and still the final score of the other', () => {
      const row = rankingRow(ranked({ juryScore: null, juryCount: 0, finalScore: 7.8 }));

      expect(row.jury).toBe('—');
      expect(row.attendees).toBe('9,1 (42)');
      expect(row.final).toBe('7,80');
    });

    it('has no position and no final score for a work nobody scored', () => {
      const row = rankingRow(
        ranked({
          position: null,
          juryScore: null,
          attendeeScore: null,
          finalScore: null,
          juryCount: 0,
          attendeeCount: 0,
        }),
      );

      expect(row).toMatchObject({ position: '—', jury: '—', attendees: '—', final: null });
    });
  });

  describe('scaleBars', () => {
    it('fills every value of the scale, also the ones nobody chose', () => {
      const bars = scaleBars({
        scaleMin: 1,
        scaleMax: 5,
        distribution: [
          { value: 4, count: 14 },
          { value: 2, count: 1 },
          { value: 5, count: 22 },
        ],
      });

      expect(bars.map((bar) => [bar.label, bar.count])).toEqual([
        ['1', 0],
        ['2', 1],
        ['3', 0],
        ['4', 14],
        ['5', 22],
      ]);
    });

    it('makes the most chosen value a full bar and the others relative to it', () => {
      const bars = scaleBars({
        scaleMin: 1,
        scaleMax: 5,
        distribution: [
          { value: 4, count: 14 },
          { value: 5, count: 22 },
        ],
      });

      expect(bars.map((bar) => bar.percent)).toEqual([0, 0, 0, 64, 100]);
    });

    it('works for a scale that does not start at 1', () => {
      const bars = scaleBars({ scaleMin: 0, scaleMax: 3, distribution: [{ value: 0, count: 2 }] });

      expect(bars.map((bar) => bar.label)).toEqual(['0', '1', '2', '3']);
      expect(bars[0].percent).toBe(100);
    });

    it('has empty bars (not a crash) when nobody answered or the backend sent nothing', () => {
      expect(
        scaleBars({ scaleMin: 1, scaleMax: 3, distribution: null }).map((b) => b.percent),
      ).toEqual([0, 0, 0]);
      expect(scaleBars({ scaleMin: null, scaleMax: null, distribution: [] })).toEqual([]);
    });
  });

  describe('yesNoBars', () => {
    it('gives two bars relative to the larger', () => {
      expect(yesNoBars({ yes: 36, no: 6 })).toEqual([
        { label: 'Sí', count: 36, percent: 100 },
        { label: 'No', count: 6, percent: 17 },
      ]);
    });

    it('treats missing counts as zero', () => {
      expect(yesNoBars({ yes: null, no: null }).map((bar) => bar.percent)).toEqual([0, 0]);
    });
  });

  describe('questionKind', () => {
    it('names each kind of question', () => {
      expect(questionKind({ type: 'Scale', scaleMin: 1, scaleMax: 5 })).toBe('Escala 1 a 5');
      expect(questionKind({ type: 'Scale', scaleMin: null, scaleMax: null })).toBe('Escala');
      expect(questionKind({ type: 'YesNo', scaleMin: null, scaleMax: null })).toBe('Sí / No');
      expect(questionKind({ type: 'Text', scaleMin: null, scaleMax: null })).toBe(
        'Respuesta abierta',
      );
    });
  });

  describe('openTexts', () => {
    it('is the list of written answers, empty when there is none', () => {
      expect(openTexts({ texts: ['Muy bien.'] })).toEqual(['Muy bien.']);
      expect(openTexts({ texts: null })).toEqual([]);
    });
  });
});
