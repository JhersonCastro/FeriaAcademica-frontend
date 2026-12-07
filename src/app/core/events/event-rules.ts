import { EventStatus, EventSummary } from './events.service';

export const EVENT_STATUS_CHIPS: Record<EventStatus, string> = {
  Configuration: 'chip--neutral',
  Published: 'chip--success',
  InProgress: 'chip--success',
  Closed: 'chip--info',
  Archived: 'chip--neutral',
  Cancelled: 'chip--danger',
};

/** Only an event still in configuration can be published. */
export function canPublish(status: EventStatus): boolean {
  return status === 'Configuration';
}

/** Only a published or ongoing event can be closed. */
export function canClose(status: EventStatus): boolean {
  return status === 'Published' || status === 'InProgress';
}

/** Stages stop being editable once the event is closed, archived or cancelled. */
export function canScheduleStages(status: EventStatus): boolean {
  return status === 'Configuration' || status === 'Published' || status === 'InProgress';
}

/** A fair that has not closed yet can be cancelled, with a reason. */
export function canCancel(status: EventStatus): boolean {
  return status === 'Configuration' || status === 'Published' || status === 'InProgress';
}

/** Only a closed fair can be archived. */
export function canArchive(status: EventStatus): boolean {
  return status === 'Closed';
}

/**
 * A live fair (published or in progress) is the only one that takes works and reviews. Without a
 * status (an old backend that does not send it) the backend has the last word.
 */
export function isLive(status: EventStatus | null | undefined): boolean {
  return !status || status === 'Published' || status === 'InProgress';
}

/** Invitations are sent until the fair closes. Without a status the backend has the last word. */
export function canInvite(status: EventStatus | null | undefined): boolean {
  return !status || status === 'Configuration' || isLive(status);
}

/** The longest cancellation reason the backend keeps. */
export const MAX_CANCELLATION_REASON = 500;

/** Message for the cancellation reason, or `null` when it can be sent (mirrors the backend). */
export function cancellationReasonError(reason: string): string | null {
  const text = reason.trim();
  if (!text) {
    return 'Escribe el motivo de la cancelación.';
  }
  return text.length > MAX_CANCELLATION_REASON
    ? `El motivo puede tener hasta ${MAX_CANCELLATION_REASON} caracteres.`
    : null;
}

/**
 * Converts the value of a `datetime-local` input (local time, no zone) to an ISO instant, or
 * `null` when it is empty or not a date.
 */
export function localDateTimeToIso(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
