import { scaleValues } from '../evaluation/evaluation-rules';
import { QuestionResult, RankedWork } from '../models/dashboard';

/** How many open answers a card shows before "Mostrar todo". */
export const OPEN_ANSWERS_PREVIEW = 3;

/** `9,04`: a score with a decimal comma, whatever the browser's language. */
export function formatScore(value: number, decimals: number): string {
  return value.toFixed(decimals).replace('.', ',');
}

/** Whole percentage of the registered people who attended; `null` when nobody registered. */
export function attendancePercent(attended: number, registered: number): number | null {
  return registered > 0 ? Math.round((attended / registered) * 100) : null;
}

/** A ranking row as the table prints it: `—` where there is nothing. */
export interface RankingRow {
  workId: string;
  title: string;
  authorName: string;
  position: string;
  /** `9,0 (3)`: the average and how many people gave it. */
  jury: string;
  attendees: string;
  /** `null` for a work nobody scored: the table shows "Sin calificar". */
  final: string | null;
}

const DASH = '—';

function partText(score: number | null, count: number): string {
  return score === null ? DASH : `${formatScore(score, 1)} (${count})`;
}

export function rankingRow(work: RankedWork): RankingRow {
  return {
    workId: work.workId,
    title: work.title,
    authorName: work.authorName,
    position: work.position === null ? DASH : String(work.position),
    jury: partText(work.juryScore, work.juryCount),
    attendees: partText(work.attendeeScore, work.attendeeCount),
    final: work.finalScore === null ? null : formatScore(work.finalScore, 2),
  };
}

/** One bar of a chart: the bar of the most chosen value is full and the others are relative to it. */
export interface Bar {
  label: string;
  count: number;
  /** 0 to 100. */
  percent: number;
}

function barsFor(entries: readonly { label: string; count: number }[]): Bar[] {
  const largest = Math.max(0, ...entries.map((entry) => entry.count));
  return entries.map((entry) => ({
    ...entry,
    percent: largest > 0 ? Math.round((entry.count / largest) * 100) : 0,
  }));
}

/**
 * Every value of the scale from `scaleMin` to `scaleMax`, also the ones nobody chose (the backend
 * only sends the values with answers).
 */
export function scaleBars(
  question: Pick<QuestionResult, 'scaleMin' | 'scaleMax' | 'distribution'>,
): Bar[] {
  const counts = new Map((question.distribution ?? []).map((item) => [item.value, item.count]));
  return barsFor(
    scaleValues(question.scaleMin, question.scaleMax).map((value) => ({
      label: String(value),
      count: counts.get(value) ?? 0,
    })),
  );
}

export function yesNoBars(question: Pick<QuestionResult, 'yes' | 'no'>): Bar[] {
  return barsFor([
    { label: 'Sí', count: question.yes ?? 0 },
    { label: 'No', count: question.no ?? 0 },
  ]);
}

/** "Escala 1 a 5", "Sí / No" or "Respuesta abierta". */
export function questionKind(
  question: Pick<QuestionResult, 'type' | 'scaleMin' | 'scaleMax'>,
): string {
  switch (question.type) {
    case 'Scale':
      return question.scaleMin !== null && question.scaleMax !== null
        ? `Escala ${question.scaleMin} a ${question.scaleMax}`
        : 'Escala';
    case 'YesNo':
      return 'Sí / No';
    default:
      return 'Respuesta abierta';
  }
}

/** The written answers, anonymous, in the order the backend sends them. */
export function openTexts(question: Pick<QuestionResult, 'texts'>): string[] {
  return question.texts ?? [];
}
