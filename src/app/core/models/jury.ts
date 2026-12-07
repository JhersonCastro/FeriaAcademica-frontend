import { WorkArtifactDto } from './work';

/** One approved work the jury member of a fair can score. */
export interface JuryWorkDto {
  workId: string;
  title: string;
  summary: string | null;
  authorName: string;
  /** The jury member wrote it: there is no score to give. */
  isOwnWork: boolean;
  /** The jury member was also its reviewer: no score either. Older backends do not send it. */
  isReviewer?: boolean;
  /** The score this jury member already gave (1 to 10), or `null`. */
  myScore: number | null;
  /** Files and links of the current attempt, plus the final version. */
  artifacts: WorkArtifactDto[];
}

/** `GET /api/events/{eventId}/jury/works`: only for the jury of that fair (else 400). */
export interface JuryWorksDto {
  eventId: string;
  /** True while the Evaluation stage is open and the fair is not closed. */
  canScore: boolean;
  evaluationStart: string | null;
  evaluationEnd: string | null;
  works: JuryWorkDto[];
}
