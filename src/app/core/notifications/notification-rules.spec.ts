import { NotificationDto } from '../models/notification';
import { EventRole } from '../models/user';
import {
  NotificationContext,
  describeNotification,
  notificationAction,
  notificationKind,
  relativeTime,
} from './notification-rules';

function reviewed(message: string): NotificationDto {
  return {
    id: '1',
    eventId: 'e1',
    type: 'WorkReviewed',
    message,
    isRead: false,
    createdAt: '2026-10-09T15:20:00Z',
  };
}

describe('notification rules (HU-022)', () => {
  it('translates an approved work', () => {
    expect(describeNotification(reviewed('Your work "Riego inteligente" was approved.'))).toEqual({
      title: 'Tu trabajo fue aprobado',
      text: 'Tu trabajo "Riego inteligente" fue aprobado.',
    });
  });

  it('translates a work sent back for correction', () => {
    const view = describeNotification(
      reviewed(
        'Your work "Riego" was sent back for correction: apply the feedback and submit it again.',
      ),
    );
    expect(view).toEqual({
      title: 'Tu trabajo fue devuelto para corregir',
      text: 'Tu trabajo "Riego" fue devuelto para corregir: aplica la retroalimentación y envíalo de nuevo.',
    });
  });

  it('reads the old "approved with changes" notices as sent back', () => {
    const view = describeNotification(
      reviewed(
        'Your work "Riego" was approved with changes: apply the feedback and submit it again.',
      ),
    );
    expect(view.title).toBe('Tu trabajo fue devuelto para corregir');
  });

  it('tells the reviewer about a submitted work and a corrected version', () => {
    const submitted = (message: string): NotificationDto => ({
      ...reviewed(message),
      type: 'WorkSubmitted',
    });
    expect(
      describeNotification(submitted('The work "Riego" was submitted for your review.')),
    ).toEqual({
      title: 'Trabajo por revisar',
      text: 'El trabajo "Riego" llegó a tu bandeja de revisión.',
    });
    expect(
      describeNotification(
        submitted('A corrected version of "Riego" was submitted for your review.'),
      ),
    ).toEqual({
      title: 'Versión corregida por revisar',
      text: 'Llegó la versión corregida de "Riego" a tu bandeja de revisión.',
    });
    expect(notificationAction(submitted('x'))).toEqual({
      commands: ['/reviews'],
      label: 'Ir a revisar trabajos',
    });
  });

  it('translates a rejection', () => {
    expect(describeNotification(reviewed('Your work "Riego" was rejected.')).title).toBe(
      'Tu trabajo fue rechazado',
    );
  });

  it('keeps quotes that belong to the work title', () => {
    const view = describeNotification(reviewed('Your work "El "mejor" riego" was approved.'));
    expect(view.text).toBe('Tu trabajo "El "mejor" riego" fue aprobado.');
  });

  it('shows unknown notifications as received', () => {
    const unknown: NotificationDto = { ...reviewed('Something happened.'), type: 'Other' };
    expect(describeNotification(unknown)).toEqual({
      title: 'Notificación',
      text: 'Something happened.',
    });
  });

  it('links a reviewed work to the works list', () => {
    expect(notificationAction(reviewed('Your work "A" was approved.'))).toEqual({
      commands: ['/works'],
      label: 'Ver mis trabajos',
    });
    expect(notificationAction({ ...reviewed('x'), type: 'Other' })).toBeNull();
  });
});

function closing(stage: string, instant = '2026-12-12T15:16:01Z', eventId: string | null = 'e1') {
  return {
    ...reviewed(`The ${stage} stage closes at ${instant}.`),
    eventId,
    type: 'StageClosing',
  };
}

describe('stage closing notices (HU-022)', () => {
  it('names the stage and the closing date in Colombia time', () => {
    // 15:16 UTC is 10:16 a. m. in Colombia (UTC−5).
    expect(describeNotification(closing('Admission'))).toEqual({
      title: 'Cierra la etapa de Admisión',
      text: 'Cierra el 12 de diciembre de 2026, 10:16 a. m. (hora de Colombia). Después ya no se pueden revisar trabajos.',
    });
  });

  it('uses the names of the timeline for each stage', () => {
    const names: Record<string, string> = {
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
    for (const [stage, name] of Object.entries(names)) {
      expect(describeNotification(closing(stage)).title, stage).toBe(`Cierra la etapa de ${name}`);
    }
  });

  it('says what stops, only where the end of the stage really stops something', () => {
    expect(describeNotification(closing('Reception')).text).toContain(
      'Después no se pueden crear, corregir ni enviar trabajos.',
    );
    expect(describeNotification(closing('Registration')).text).toContain(
      'Después no se aceptan más inscripciones.',
    );
    expect(describeNotification(closing('Evaluation')).text).toContain(
      'Después no se pueden dar ni cambiar calificaciones.',
    );
    expect(describeNotification(closing('Call')).text).toBe(
      'Cierra el 12 de diciembre de 2026, 10:16 a. m. (hora de Colombia).',
    );
  });

  it('shows the day in Colombia even when it is already the next one in UTC', () => {
    expect(describeNotification(closing('Evaluation', '2026-12-09T03:30:00Z')).text).toContain(
      'Cierra el 8 de diciembre de 2026, 10:30 p. m.',
    );
  });

  it('keeps an unknown stage name and falls back to the message when it cannot be read', () => {
    expect(describeNotification(closing('Banquet')).title).toBe('Cierra la etapa de Banquet');
    const garbled = { ...closing('Admission'), message: 'Something about a stage.' };
    expect(describeNotification(garbled)).toEqual({
      title: 'Notificación',
      text: 'Something about a stage.',
    });
    const badDate = closing('Admission', 'not-a-date');
    expect(describeNotification(badDate).title).toBe('Notificación');
  });

  /** A person with these roles in fair `e1`, and none anywhere else. */
  const as = (...roles: EventRole[]): NotificationContext => ({
    hasRole: (eventId, role) => eventId === 'e1' && roles.includes(role),
  });

  it('leads each stage to the screen of the people who work there', () => {
    expect(notificationAction(closing('Reception'), as('Participant'))).toEqual({
      commands: ['/works'],
      label: 'Ir a mis trabajos',
    });
    expect(notificationAction(closing('Admission'), as('Teacher'))).toEqual({
      commands: ['/reviews'],
      label: 'Ir a revisar trabajos',
    });
  });

  it('leads nowhere when the person does not work in that stage, e.g. a coordinator', () => {
    expect(notificationAction(closing('Reception'), as())).toBeNull();
    expect(notificationAction(closing('Admission'), as('Participant', 'Jury'))).toBeNull();
    expect(notificationAction(closing('Admission'))).toBeNull();
    expect(notificationAction(closing('Evaluation'), as())).toBeNull();
  });

  it('does not look at the roles of another fair', () => {
    expect(notificationAction(closing('Admission', undefined, 'e2'), as('Teacher'))).toBeNull();
    expect(notificationAction(closing('Admission', undefined, null), as('Teacher'))).toBeNull();
  });

  it('has no screen for the stages nobody acts on', () => {
    const everything = as('Teacher', 'Jury', 'Participant', 'Attendee');
    for (const stage of [
      'Configuration',
      'Call',
      'Nomination',
      'Registration',
      'Event',
      'Results',
      'Publication',
    ]) {
      expect(notificationAction(closing(stage), everything), stage).toBeNull();
    }
  });

  it('sends the evaluation notice to the scoring page for the jury and to /evaluate for the rest', () => {
    expect(notificationAction(closing('Evaluation'), as('Jury'))).toEqual({
      commands: ['/events', 'e1', 'jury'],
      label: 'Ir a calificar trabajos',
    });
    expect(notificationAction(closing('Evaluation'), as('Attendee'))).toEqual({
      commands: ['/evaluate'],
      label: 'Ir a evaluar trabajos',
    });
    expect(notificationAction(closing('Evaluation', undefined, 'e2'), as('Jury'))).toBeNull();
  });
});

describe('final version notices', () => {
  const delivered: NotificationDto = {
    ...reviewed('The final version of "Plataforma de aire" was submitted.'),
    type: 'FinalVersionSubmitted',
  };

  it('tells the reviewer a final version arrived', () => {
    expect(describeNotification(delivered)).toEqual({
      title: 'Versión final recibida',
      text: 'Se entregó la versión final de "Plataforma de aire".',
    });
    expect(notificationAction(delivered)).toEqual({
      commands: ['/reviews', 'approved'],
      label: 'Ver trabajos aprobados',
    });
  });
});

describe('notification kinds', () => {
  it('labels the notices the way the inbox groups them', () => {
    expect(notificationKind(closing('Admission'))).toBe('Aviso');
    expect(notificationKind({ ...reviewed('x'), type: 'FinalVersionSubmitted' })).toBe('Entrega');
    expect(notificationKind(reviewed('x'))).toBe('Revisión');
    expect(notificationKind({ ...reviewed('x'), type: 'WorkSubmitted' })).toBe('Revisión');
    expect(notificationKind({ ...reviewed('x'), type: 'Other' })).toBeNull();
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-12-07T15:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it('says "ahora" for the last minute and for a clock that is ahead', () => {
    expect(relativeTime(ago(20_000), now)).toBe('ahora');
    expect(relativeTime(ago(-5 * MIN), now)).toBe('ahora');
  });

  it('counts minutes, hours and days', () => {
    expect(relativeTime(ago(5 * MIN), now)).toBe('hace 5 min');
    expect(relativeTime(ago(2 * HOUR + 10 * MIN), now)).toBe('hace 2 h');
    expect(relativeTime(ago(DAY + HOUR), now)).toBe('ayer');
    expect(relativeTime(ago(2 * DAY + HOUR), now)).toBe('hace 2 días');
    expect(relativeTime(ago(30 * DAY), now)).toBe('hace 30 días');
  });

  it('gives the date past a month', () => {
    expect(relativeTime('2026-10-27T20:12:00Z', now)).toBe('27 oct 2026 · 3:12 p. m.');
  });
});
