import { HttpErrorResponse } from '@angular/common/http';
import {
  API_MESSAGES,
  apiErrorMessage,
  isApiMessage,
  isRateLimited,
  translateApiMessage,
} from './api-error';

function businessError(detail: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: { title: 'Business rule violation', detail, status: 400 },
  });
}

describe('apiErrorMessage', () => {
  it('translates known business rule messages', () => {
    expect(apiErrorMessage(businessError('A user with this email already exists.'))).toBe(
      'Ya existe un usuario con este correo.',
    );
  });

  it('translates each joined password error', () => {
    const detail =
      "Passwords must have at least one non alphanumeric character. Passwords must have at least one digit ('0'-'9').";
    expect(apiErrorMessage(businessError(detail))).toBe(
      'La contraseña debe incluir al menos un símbolo. La contraseña debe incluir al menos un número.',
    );
  });

  it('shows unknown details as received', () => {
    expect(apiErrorMessage(businessError('Something new.'))).toBe('Something new.');
  });

  it('translates the rule for creating a fair without a name', () => {
    expect(apiErrorMessage(businessError('Name is required.'))).toBe(
      'El nombre de la feria es obligatorio.',
    );
  });

  it('translates the registration and attendance rules', () => {
    expect(
      apiErrorMessage(
        businessError(
          'An event in state Configuration does not accept registrations or attendance.',
        ),
      ),
    ).toBe('Esta feria no está abierta a inscripciones ni asistencia en este momento.');
    expect(translateApiMessage('This QR code is not registered for this event.')).toBe(
      'Este QR no corresponde a ninguna inscripción de esta feria.',
    );
  });

  it('translates every rule of the jury scoring', () => {
    const rules: Record<string, string> = {
      'The score is required.': 'Elige una calificación.',
      'The score must be between 1 and 10.': 'La calificación va de 1 a 10.',
      'Only a jury member of the event can score its works.':
        'Solo el jurado de la feria puede calificar sus trabajos.',
      'The evaluation stage is not open.':
        'La etapa de evaluación no está abierta: solo se puede evaluar mientras dura.',
      'You cannot evaluate your own work.': 'No puedes evaluar tu propio trabajo.',
      'This work cannot be evaluated.': 'Este trabajo no se puede calificar.',
      'You cannot score a work you reviewed.': 'No puedes calificar un trabajo que revisaste.',
    };
    for (const [detail, text] of Object.entries(rules)) {
      expect(apiErrorMessage(businessError(detail)), detail).toBe(text);
    }
  });

  it('translates the certificate template rules, keeping the marker and the limit', () => {
    const rules: Record<string, string> = {
      'The certificate title is required.': 'El título del certificado es obligatorio.',
      'The certificate body is required.': 'El texto del certificado es obligatorio.',
      'The certificate title can have at most 100 characters.':
        'El título del certificado puede tener hasta 100 caracteres.',
      'The certificate body can have at most 1000 characters.':
        'El texto del certificado puede tener hasta 1000 caracteres.',
      'The certificate signer name can have at most 100 characters.':
        'El nombre del firmante puede tener hasta 100 caracteres.',
      'The certificate signer role can have at most 100 characters.':
        'El cargo del firmante puede tener hasta 100 caracteres.',
      'The placeholder {trabajo} is not known.':
        'El marcador {trabajo} no es válido. Usa {nombre}, {feria}, {tipo} o {fecha}.',
    };
    for (const [detail, text] of Object.entries(rules)) {
      expect(apiErrorMessage(businessError(detail)), detail).toBe(text);
    }
  });

  it('translates the remaining rules the backend added with its last changes', () => {
    expect(translateApiMessage('Send at least one stage.')).toBe(
      'Agrega al menos una etapa para guardar el cronograma.',
    );
    expect(translateApiMessage('A title is required.')).toBe(
      'El título del trabajo es obligatorio.',
    );
    expect(translateApiMessage('The event has no evaluation.')).toContain('no tiene preguntas');
  });

  it('translates the state and date rules of the backend (admission, registration, final version)', () => {
    const rules: Record<string, string> = {
      'The admission stage is over.':
        'La etapa de admisión terminó: ya no se pueden abrir ni decidir revisiones.',
      'The Registration stage has not started yet.': 'Las inscripciones todavía no abren.',
      'The Registration stage is over.': 'Las inscripciones de esta feria ya cerraron.',
      'An event in state Cancelled does not accept the final version.':
        'Esta feria ya no recibe la versión final.',
      'An event in state Archived does not accept the final version.':
        'Esta feria ya no recibe la versión final.',
      'An event in state Closed does not accept invitations.':
        'En su estado actual, esta feria ya no admite invitaciones.',
    };
    for (const [detail, text] of Object.entries(rules)) {
      expect(translateApiMessage(detail), detail).toBe(text);
    }
  });

  it('calls the platform administrator "administrador" in the messages about that role', () => {
    expect(translateApiMessage('Coordinator is a global role: it is not assigned per event.')).toBe(
      'El coordinador es un rol global: lo nombra el administrador y no se asigna por feria.',
    );
    expect(
      translateApiMessage('A super admin cannot register as an attendee or get an attendance QR.'),
    ).toBe('El administrador no puede inscribirse como asistente ni tener QR de ingreso.');
  });

  it('says there were too many attempts for a 429, whatever the body', () => {
    const tooMany = new HttpErrorResponse({ status: 429 });

    expect(isRateLimited(tooMany)).toBe(true);
    expect(isRateLimited(new HttpErrorResponse({ status: 400 }))).toBe(false);
    expect(isRateLimited(new Error('x'))).toBe(false);
    expect(apiErrorMessage(tooMany)).toContain('demasiados intentos');
  });

  it('explains when the server cannot be reached', () => {
    expect(apiErrorMessage(new HttpErrorResponse({ status: 0 }))).toContain('No hay conexión');
  });
});

describe('isApiMessage', () => {
  it('recognises the expired link message', () => {
    expect(isApiMessage(businessError(API_MESSAGES.invalidLink), API_MESSAGES.invalidLink)).toBe(
      true,
    );
  });
});
