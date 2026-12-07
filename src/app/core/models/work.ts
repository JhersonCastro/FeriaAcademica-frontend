import { EventStatus } from '../events/events.service';

export type WorkStatus =
  | 'Draft'
  | 'Submitted'
  | 'InReview'
  | 'Admitted'
  | 'Evaluated'
  | 'RejectedDefinitively'
  | 'Cancelled';

/** Result stored for each review attempt (`WorkReviewDto.result`, `MyWorkDto.lastReviewResult`). */
export type ReviewResult = 'Admitted' | 'SentBack' | 'DefinitiveRejection';

/** What the reviewer chooses (`POST /api/reviews/{workId}/decision`). */
export type ReviewDecision = 'Approved' | 'SendBack' | 'Rejected';

export type ArtifactTypeName = 'Document' | 'Poster' | 'Presentation' | 'Video' | 'Code' | 'Other';

/** `GET /api/works/mine`: one of the signed-in participant's works. */
export interface MyWorkDto {
  id: string;
  eventId: string;
  eventName: string;
  title: string;
  status: WorkStatus;
  currentAttempt: number;
  rejectionCount: number;
  maxRejections: number;
  submittedAt: string | null;
  submissionDeadline: string | null;
  lastReviewResult: ReviewResult | null;
  lastReviewObservations: string | null;
  /** Place in the reviewer's queue (1 is next): only while the work is `Submitted`, else `null`. */
  queuePosition?: number | null;
}

/**
 * A file or link of a work. Every attempt keeps its own: the ones of `currentAttempt` are what the
 * reviewer sees, the earlier ones are history.
 */
export interface WorkArtifactDto {
  id: string;
  type: ArtifactTypeName;
  version: number;
  /** The attempt of the work the artifact was uploaded in. */
  attempt: number;
  fileUrl: string | null;
  linkUrl: string | null;
  uploadedAt: string;
  /** Marks the definitive document of an approved work. Only `GET /api/works/{id}` sends it. */
  isFinal?: boolean;
  /** Original name of an uploaded file; `null` for links and for files uploaded before the backend kept it. */
  fileName?: string | null;
  /** Size in bytes of an uploaded file; `null` like the name. */
  sizeBytes?: number | null;
}

/** The reviewer's decision and feedback on one attempt. */
export interface WorkReviewDto {
  attempt: number;
  result: ReviewResult;
  observations: string | null;
  resolvedAt: string | null;
}

/** `GET /api/works/{id}`: only the author can read it. */
export interface WorkDto {
  id: string;
  participationId: string;
  eventId: string;
  eventName: string;
  professorId: string;
  title: string;
  summary: string | null;
  status: WorkStatus;
  currentAttempt: number;
  rejectionCount: number;
  maxRejections: number;
  submittedAt: string | null;
  submissionDeadline: string | null;
  closure: string | null;
  closureReason: string | null;
  closedAt: string | null;
  /** The status of the fair: only a live one (published or in progress) takes new versions. */
  eventStatus?: EventStatus;
  /** Place in the reviewer's queue (1 is next): only while the work is `Submitted`, else `null`. */
  queuePosition?: number | null;
  artifacts: WorkArtifactDto[];
  reviews: WorkReviewDto[];
}

/**
 * `GET /api/reviews/assigned`: works waiting for the signed-in reviewer (Submitted or InReview).
 * `GET /api/reviews/approved` has the same shape for the ones already approved (Admitted or Evaluated).
 */
export interface AssignedWorkDto {
  id: string;
  eventId: string;
  eventName: string;
  title: string;
  summary: string | null;
  status: WorkStatus;
  currentAttempt: number;
  rejectionCount: number;
  maxRejections: number;
  enqueuedAt: string | null;
  /** The status of the fair: only a live one (published or in progress) takes reviews. */
  eventStatus?: EventStatus;
  /** Place in this reviewer's queue (1 is next): only while the work is `Submitted`, else `null`. */
  queuePosition?: number | null;
  /**
   * False once the reception stage ended or the fair is no longer live: the work can only be
   * approved or rejected.
   */
  canSendBack: boolean;
  /** The files and links of the attempt under review, plus the final version if delivered. */
  artifacts: WorkArtifactDto[];
}

export interface AddLinkArtifactRequest {
  type: ArtifactTypeName;
  linkUrl: string;
}

export interface AddedArtifact {
  id: string;
  version: number;
}

/** `POST /api/works` (HU-010): the work is created as a draft under the author's participation. */
export interface CreateWorkRequest {
  participationId: string;
  /**
   * The reviewer: the professor who invited the participant (`ParticipationDto.invitedBy`).
   * Once the backend assigns it by itself (T-12) this field can be dropped.
   */
  professorId: string;
  title: string;
  summary: string | null;
}

/** Progress of a file upload: `percent` while it goes, then the artifact the backend created. */
export type UploadProgress =
  { kind: 'progress'; percent: number } | { kind: 'done'; artifact: AddedArtifact };
