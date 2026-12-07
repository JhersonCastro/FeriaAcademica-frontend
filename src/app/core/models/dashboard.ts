import { QuestionType } from './evaluation';

/** Certificates that exist: one is generated the first time its holder downloads it. */
export interface CertificateCounts {
  attendance: number;
  participation: number;
  recognition: number;
  total: number;
}

/**
 * One approved work in the ranking. The final score is 70 % jury + 30 % attendees, all on a scale
 * of 1 to 10; with only one of the two parts, that part is the final score. A work nobody scored
 * has no position and no final score.
 */
export interface RankedWork {
  workId: string;
  title: string;
  authorName: string;
  position: number | null;
  juryScore: number | null;
  attendeeScore: number | null;
  finalScore: number | null;
  /** How many jury members scored it. */
  juryCount: number;
  /** How many attendees evaluated it. */
  attendeeCount: number;
}

/** How many people picked a value of a scale question. Only the values with answers come. */
export interface ScaleCount {
  value: number;
  count: number;
}

/**
 * The results of one evaluation question. Which fields are filled depends on `type`: `Scale` has
 * `distribution`, `YesNo` has `yes` and `no`, `Text` has `texts` (anonymous).
 */
export interface QuestionResult {
  id: string;
  type: QuestionType;
  text: string;
  scaleMin: number | null;
  scaleMax: number | null;
  answers: number;
  yes: number | null;
  no: number | null;
  distribution: ScaleCount[] | null;
  texts: string[] | null;
}

/** `GET /api/events/{id}/dashboard` (coordinator): the numbers of a fair, worked out on each request. */
export interface EventDashboardDto {
  eventId: string;
  eventName: string;
  certificates: CertificateCounts;
  registered: number;
  attended: number;
  /** Already ordered: the ones without a score go last. */
  ranking: RankedWork[];
  questions: QuestionResult[];
  generatedAt: string;
}
