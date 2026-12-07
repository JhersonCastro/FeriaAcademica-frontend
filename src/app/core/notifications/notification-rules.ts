import { formatLongStageDate, formatStageDate } from '../events/stage-plan';
import { NotificationDto } from '../models/notification';
import { EventRole } from '../models/user';

export interface NotificationView {
  title: string;
  text: string;
}

/** Type the backend gives to the notice a participant gets when a reviewer decides on a work. */
export const WORK_REVIEWED = 'WorkReviewed';

/** Type of the notice the reviewer gets when a work (or its corrected version) is submitted. */
export const WORK_SUBMITTED = 'WorkSubmitted';

/** Type of the notice the reviewer gets when a participant delivers the final version of a work. */
export const FINAL_VERSION_SUBMITTED = 'FinalVersionSubmitted';

/** Type of the notice that says a stage of the fair is about to close. */
export const STAGE_CLOSING = 'StageClosing';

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
const FINAL_VERSION_MESSAGE = /^The final version of "(.+)" was submitted\./s;

/** "The Evaluation stage closes at 2026-12-08T15:16:01Z." The instant is in UTC. */
const STAGE_CLOSING_MESSAGE = /^The (\w+) stage closes at (\S+)\./;

/** The stages as the fair's timeline names them. */
const STAGE_NAMES: Record<string, string> = {
  Configuration: 'Configuración',
  Call: 'Convocatoria',
  Nomination: 'Nominación',
  Reception: 'Recepción de trabajos',
  Admission: 'Admisión',
  Registration: 'Inscripciones',
  Event: 'Evento',
  Evaluation: 'Evaluación',
  Results: 'Resultados',
  Publication: 'Publicación',
};

/**
 * What stops when the stage closes, only for the stages whose end really stops something in the
 * backend (the others are announced without a note). It is written as a fact, not as advice,
 * because the coordinators get the notice of every stage while a fair is not published yet.
 */
const STAGE_CLOSING_HINTS: Record<string, string> = {
  Reception: 'Después no se pueden crear, corregir ni enviar trabajos.',
  Admission: 'Después ya no se pueden revisar trabajos.',
  Registration: 'Después no se aceptan más inscripciones.',
  Evaluation: 'Después no se pueden dar ni cambiar calificaciones.',
};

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
  if (notification.type === FINAL_VERSION_SUBMITTED) {
    const delivered = FINAL_VERSION_MESSAGE.exec(notification.message);
    if (delivered) {
      return {
        title: 'Versión final recibida',
        text: `Se entregó la versión final de "${delivered[1]}".`,
      };
    }
  }
  if (notification.type === STAGE_CLOSING) {
    const closing = STAGE_CLOSING_MESSAGE.exec(notification.message);
    if (closing && !Number.isNaN(new Date(closing[2]).getTime())) {
      const [, stage, instant] = closing;
      const hint = STAGE_CLOSING_HINTS[stage];
      return {
        title: `Cierra la etapa de ${STAGE_NAMES[stage] ?? stage}`,
        text:
          `Cierra el ${formatLongStageDate(instant)} (hora de Colombia).` +
          (hint ? ` ${hint}` : ''),
      };
    }
  }
  return { title: 'Notificación', text: notification.message };
}

/** The label that tells what a notification is about, shown as a chip. */
export type NotificationKind = 'Aviso' | 'Entrega' | 'Revisión';

export const NOTIFICATION_KIND_CHIPS: Record<NotificationKind, string> = {
  Aviso: 'chip--warning',
  Entrega: 'chip--neutral',
  Revisión: 'chip--neutral',
};

export function notificationKind(notification: NotificationDto): NotificationKind | null {
  switch (notification.type) {
    case STAGE_CLOSING:
      return 'Aviso';
    case FINAL_VERSION_SUBMITTED:
      return 'Entrega';
    case WORK_REVIEWED:
    case WORK_SUBMITTED:
      return 'Revisión';
    default:
      return null;
  }
}

/** Where a notification leads and how the button that goes there reads. */
export interface NotificationAction {
  commands: string[];
  label: string;
}

/**
 * What the page knows about the person. A stage notice only leads to the screen of that stage when
 * the person works there: a coordinator who is not a teacher would end up on "no autorizado".
 */
export interface NotificationContext {
  /** True when the person holds that role in that fair. */
  hasRole(eventId: string, role: EventRole): boolean;
}

/** The screen a notification leads to, if it has a natural destination for this person. */
export function notificationAction(
  notification: NotificationDto,
  context?: NotificationContext,
): NotificationAction | null {
  switch (notification.type) {
    case WORK_REVIEWED:
      return { commands: ['/works'], label: 'Ver mis trabajos' };
    case WORK_SUBMITTED:
      return { commands: ['/reviews'], label: 'Ir a revisar trabajos' };
    case FINAL_VERSION_SUBMITTED:
      return { commands: ['/reviews', 'approved'], label: 'Ver trabajos aprobados' };
    case STAGE_CLOSING:
      return stageClosingAction(notification, context);
    default:
      return null;
  }
}

function stageClosingAction(
  notification: NotificationDto,
  context?: NotificationContext,
): NotificationAction | null {
  const stage = STAGE_CLOSING_MESSAGE.exec(notification.message)?.[1];
  const eventId = notification.eventId;
  const has = (role: EventRole) => !!eventId && !!context?.hasRole(eventId, role);
  switch (stage) {
    case 'Reception':
      return has('Participant') ? { commands: ['/works'], label: 'Ir a mis trabajos' } : null;
    case 'Admission':
      return has('Teacher') ? { commands: ['/reviews'], label: 'Ir a revisar trabajos' } : null;
    case 'Evaluation':
      if (has('Jury')) {
        return { commands: ['/events', eventId!, 'jury'], label: 'Ir a calificar trabajos' };
      }
      return has('Attendee') || has('Participant') || has('Teacher')
        ? { commands: ['/evaluate'], label: 'Ir a evaluar trabajos' }
        : null;
    default:
      return null;
  }
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * How long ago a notification arrived: "hace 2 h", "ayer", "hace 3 días". Past a month it gives
 * the date instead, since "hace 45 días" says little.
 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const elapsed = now.getTime() - new Date(iso).getTime();
  if (!(elapsed >= MINUTE_MS)) {
    return 'ahora';
  }
  if (elapsed < HOUR_MS) {
    return `hace ${Math.floor(elapsed / MINUTE_MS)} min`;
  }
  if (elapsed < DAY_MS) {
    return `hace ${Math.floor(elapsed / HOUR_MS)} h`;
  }
  const days = Math.floor(elapsed / DAY_MS);
  if (days === 1) {
    return 'ayer';
  }
  return days <= 30 ? `hace ${days} días` : formatStageDate(iso);
}
