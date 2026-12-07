import { NotificationDto } from '../models/notification';

export interface NotificationView {
  title: string;
  text: string;
}

/** Type the backend gives to the notice a participant gets when a reviewer decides on a work. */
export const WORK_REVIEWED = 'WorkReviewed';

/** Type of the notice the reviewer gets when a work (or its corrected version) is submitted. */
export const WORK_SUBMITTED = 'WorkSubmitted';

/**
 * "Approved with changes" is how the backend called a work sent back for correction before; the
 * notifications already stored keep that text.
 */
const WORK_REVIEWED_MESSAGE =
  /^Your work "(.+)" was (approved with changes|sent back for correction|approved|rejected)\b/s;

const SENT_BACK: NotificationView = {
  title: 'Tu trabajo fue devuelto para corregir',
  text: 'fue devuelto para corregir: aplica la retroalimentación y envíalo de nuevo.',
};

/** `text` finishes the sentence that starts with the work title. */
const WORK_OUTCOMES: Record<string, NotificationView> = {
  approved: { title: 'Tu trabajo fue aprobado', text: 'fue aprobado.' },
  'approved with changes': SENT_BACK,
  'sent back for correction': SENT_BACK,
  rejected: { title: 'Tu trabajo fue rechazado', text: 'fue rechazado.' },
};

const WORK_SUBMITTED_MESSAGE = /^The work "(.+)" was submitted for your review\./s;
const CORRECTED_VERSION_MESSAGE = /^A corrected version of "(.+)" was submitted for your review\./s;

/**
 * Spanish title and text for a notification. The backend writes the message in English, so the
 * known ones are translated; anything else is shown as received.
 */
export function describeNotification(notification: NotificationDto): NotificationView {
  if (notification.type === WORK_REVIEWED) {
    const match = WORK_REVIEWED_MESSAGE.exec(notification.message);
    const outcome = match ? WORK_OUTCOMES[match[2]] : undefined;
    if (match && outcome) {
      return { title: outcome.title, text: `Tu trabajo "${match[1]}" ${outcome.text}` };
    }
  }
  if (notification.type === WORK_SUBMITTED) {
    const corrected = CORRECTED_VERSION_MESSAGE.exec(notification.message);
    if (corrected) {
      return {
        title: 'Versión corregida por revisar',
        text: `Llegó la versión corregida de "${corrected[1]}" a tu bandeja de revisión.`,
      };
    }
    const submitted = WORK_SUBMITTED_MESSAGE.exec(notification.message);
    if (submitted) {
      return {
        title: 'Trabajo por revisar',
        text: `El trabajo "${submitted[1]}" llegó a tu bandeja de revisión.`,
      };
    }
  }
  return { title: 'Notificación', text: notification.message };
}

/** Route a notification leads to, if it has a natural destination. */
export function notificationLink(notification: NotificationDto): string[] | null {
  switch (notification.type) {
    case WORK_REVIEWED:
      return ['/works'];
    case WORK_SUBMITTED:
      return ['/reviews'];
    default:
      return null;
  }
}
