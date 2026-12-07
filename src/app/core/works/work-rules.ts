import { environment } from '../../../environments/environment';
import type { EventStatus } from '../events/events.service';
import {
  ArtifactTypeName,
  ReviewDecision,
  ReviewResult,
  WorkArtifactDto,
  WorkReviewDto,
  WorkStatus,
} from '../models/work';

export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  Draft: 'Borrador',
  Submitted: 'Enviado',
  InReview: 'En revisión',
  Admitted: 'Aprobado',
  Evaluated: 'Evaluado',
  RejectedDefinitively: 'Rechazado',
  Cancelled: 'Cancelado',
};

export const WORK_STATUS_CHIPS: Record<WorkStatus, string> = {
  Draft: 'chip--neutral',
  Submitted: 'chip--info',
  InReview: 'chip--warning',
  Admitted: 'chip--success',
  Evaluated: 'chip--success',
  RejectedDefinitively: 'chip--danger',
  Cancelled: 'chip--neutral',
};

/**
 * Where a submitted work stands in its reviewer's queue (1 is next to be reviewed), or `null` when
 * the backend sent none or the work is not waiting any more: once the reviewer opens it, the
 * position stops being meaningful.
 */
export function queuePositionOf(work: {
  status: WorkStatus;
  queuePosition?: number | null;
}): number | null {
  const position = work.queuePosition;
  return work.status === 'Submitted' && typeof position === 'number' && position >= 1
    ? position
    : null;
}

export const REVIEW_RESULT_LABELS: Record<ReviewResult, string> = {
  Admitted: 'Aprobado',
  SentBack: 'Devuelto para corregir',
  DefinitiveRejection: 'Rechazado',
};

export const REVIEW_RESULT_CHIPS: Record<ReviewResult, string> = {
  Admitted: 'chip--success',
  SentBack: 'chip--warning',
  DefinitiveRejection: 'chip--danger',
};

export const REVIEW_DECISIONS: readonly ReviewDecision[] = ['Approved', 'SendBack', 'Rejected'];

export const REVIEW_DECISION_LABELS: Record<ReviewDecision, string> = {
  Approved: 'Aprobado',
  SendBack: 'Devolver para corregir',
  Rejected: 'Rechazado',
};

export const REVIEW_DECISION_HINTS: Record<ReviewDecision, string> = {
  Approved: 'El trabajo queda admitido en la feria. La retroalimentación es opcional.',
  SendBack:
    'El trabajo vuelve a Borrador para que el participante lo corrija y lo reenvíe. Solo mientras la recepción de trabajos siga abierta.',
  Rejected: 'El trabajo se cierra en esta feria. Explica el motivo al participante.',
};

/** Why "send back" cannot be chosen once the reception stage ended (`Work.CanSendBack`). */
export const SEND_BACK_CLOSED_HINT =
  'La recepción de trabajos ya cerró: el participante no podría corregirlo. Apruébalo o recházalo.';

export const ARTIFACT_TYPES: readonly ArtifactTypeName[] = [
  'Document',
  'Poster',
  'Presentation',
  'Video',
  'Code',
  'Other',
];

export const ARTIFACT_TYPE_LABELS: Record<ArtifactTypeName, string> = {
  Document: 'Documento',
  Poster: 'Póster',
  Presentation: 'Presentación',
  Video: 'Video',
  Code: 'Código',
  Other: 'Otro',
};

export interface ArtifactRow extends WorkArtifactDto {
  /** Of the current attempt (or the final version): what the reviewer sees. */
  current: boolean;
}

/**
 * Every artifact, the current attempt first and then the earlier ones; inside an attempt, by type
 * and newest version first.
 */
export function artifactRows(
  artifacts: readonly WorkArtifactDto[],
  currentAttempt: number,
): ArtifactRow[] {
  return [...artifacts]
    .sort(
      (a, b) =>
        b.attempt - a.attempt ||
        ARTIFACT_TYPES.indexOf(a.type) - ARTIFACT_TYPES.indexOf(b.type) ||
        b.version - a.version,
    )
    .map((artifact) => ({
      ...artifact,
      current: artifact.attempt === currentAttempt || !!artifact.isFinal,
    }));
}

/** Files and links an attempt can hold (`Work.MaxArtifactsPerAttempt`); the final version does not count. */
export const MAX_ARTIFACTS_PER_ATTEMPT = 5;

/** How many files and links the attempt already has, leaving out the final version. */
export function attemptArtifactCount(
  artifacts: readonly Pick<WorkArtifactDto, 'attempt' | 'isFinal'>[],
  attempt: number,
): number {
  return artifacts.filter((artifact) => artifact.attempt === attempt && !artifact.isFinal).length;
}

/**
 * What an artifact is called in the list: the original file name when the backend sends it, the
 * host of a link, or `null` when an uploaded file arrives without a name (files uploaded before
 * the backend kept it).
 */
export function artifactName(
  artifact: Pick<WorkArtifactDto, 'fileName' | 'linkUrl'>,
): string | null {
  if (artifact.fileName) {
    return artifact.fileName;
  }
  if (artifact.linkUrl) {
    try {
      return new URL(artifact.linkUrl).hostname;
    } catch {
      return 'Enlace';
    }
  }
  return null;
}

/**
 * Where to open an artifact. Links go as they are; an uploaded file is an API path
 * (`/api/works/{id}/files/{fileId}`), so it needs the API's origin when the front is deployed on
 * another one. `null` when the artifact has neither.
 */
export function artifactHref(
  artifact: Pick<WorkArtifactDto, 'fileUrl' | 'linkUrl'>,
  apiBaseUrl: string = environment.apiBaseUrl,
): string | null {
  if (artifact.linkUrl) {
    return artifact.linkUrl;
  }
  if (!artifact.fileUrl) {
    return null;
  }
  return artifact.fileUrl.startsWith('/') ? `${apiBaseUrl}${artifact.fileUrl}` : artifact.fileUrl;
}

/** Most recent review first (the backend lists them by attempt). */
export function reviewsNewestFirst(reviews: readonly WorkReviewDto[]): WorkReviewDto[] {
  return [...reviews].sort((a, b) => b.attempt - a.attempt);
}

export function isDeadlinePassed(deadline: string | null, now: Date = new Date()): boolean {
  return deadline !== null && now.getTime() > new Date(deadline).getTime();
}

/** Before the Reception stage starts no work can be created (`submissionOpensAt` of the fair). */
export function isReceptionNotOpen(
  opensAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  return !!opensAt && now.getTime() < new Date(opensAt).getTime();
}

/**
 * The author can upload a new version while the work is a draft, or take a submitted work that
 * nobody opened yet back to draft. Both only until the submission deadline (backend rule).
 */
export function canReplace(
  status: WorkStatus,
  deadline: string | null,
  now: Date = new Date(),
): boolean {
  return (status === 'Draft' || status === 'Submitted') && !isDeadlinePassed(deadline, now);
}

/**
 * An approved work (`Admitted` or `Evaluated`) that has no final version yet can receive it, once
 * (`Work.SubmitFinalVersion`).
 */
export function canSubmitFinalVersion(
  status: WorkStatus,
  artifacts: readonly Pick<WorkArtifactDto, 'isFinal'>[],
): boolean {
  return (status === 'Admitted' || status === 'Evaluated') && !artifacts.some((a) => a.isFinal);
}

/**
 * A cancelled or archived fair no longer takes the final version. A closed one still does: the
 * participation certificate needs it and is only handed out after closing
 * (`AcademicEvent.EnsureAcceptsFinalVersion`). Without the status, the backend decides.
 */
export function fairAcceptsFinalVersion(status: EventStatus | undefined): boolean {
  return status !== 'Cancelled' && status !== 'Archived';
}

/** A draft can be withdrawn at any time: that cancels the work (`Work.Withdraw`). */
export function canWithdraw(status: WorkStatus): boolean {
  return status === 'Draft';
}

/**
 * A submitted work that nobody opened yet goes back to draft, losing its place in the queue.
 * Only until the submission deadline; once a reviewer opens it, it can no longer be withdrawn.
 */
export function canReturnToDraft(
  status: WorkStatus,
  deadline: string | null,
  now: Date = new Date(),
): boolean {
  return status === 'Submitted' && !isDeadlinePassed(deadline, now);
}

export interface SendRequirement {
  label: string;
  met: boolean;
}

/**
 * What a draft needs before it enters the queue: an artifact and an open call (`Work.Submit`).
 * The backend counts the artifacts of every attempt, but the reviewer only sees the ones of the
 * current attempt, so pass that count: a corrected version must bring its own files.
 */
export function sendRequirements(
  artifactCount: number,
  deadline: string | null,
  now: Date = new Date(),
): SendRequirement[] {
  return [
    { label: 'Al menos un adjunto (archivo o enlace) en este intento', met: artifactCount > 0 },
    { label: 'Dentro de la fecha límite de envío', met: !isDeadlinePassed(deadline, now) },
  ];
}

/** Message for the decision form, or `null` when it can be sent (mirrors `Work.Decide`). */
export function decisionError(decision: ReviewDecision | null, feedback: string): string | null {
  if (!decision) {
    return 'Selecciona una decisión.';
  }
  if (decision !== 'Approved' && !feedback.trim()) {
    return 'Debes escribir la retroalimentación antes de guardar esta decisión.';
  }
  return null;
}

/** What the backend accepts as an uploaded artifact (`ArtifactFileRules`): a PDF up to 10 MB. */
export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

/** Message for a file that cannot be uploaded, or `null` when it can (mirrors the backend). */
export function fileError(file: { name: string; size: number }): string | null {
  if (!file.name.trim().toLowerCase().endsWith('.pdf')) {
    return 'Solo se aceptan archivos PDF.';
  }
  if (file.size === 0) {
    return 'El archivo está vacío.';
  }
  if (file.size > MAX_FILE_BYTES) {
    return `El archivo supera el tamaño máximo de ${MAX_FILE_MB} MB.`;
  }
  return null;
}

/** "2,4 MB" / "340 KB": the size shown next to a chosen file. */
export function fileSizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Same check the backend applies to artifact links: an absolute http or https URL. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
