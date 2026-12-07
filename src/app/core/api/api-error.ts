import { HttpErrorResponse } from '@angular/common/http';

/** Backend business-rule messages the UI needs to recognise. */
export const API_MESSAGES = {
  invalidCredentials: 'Invalid email or password, or the account is temporarily locked.',
  invalidLink: 'The link is invalid or has expired.',
  notRegistered: 'You are not registered for this event.',
} as const;

/**
 * Spanish text for the `detail` messages the backend sends (DomainException and Identity
 * password errors). Several Identity errors arrive joined in one string, so each is replaced
 * in place; anything unknown is shown as received.
 */
const TRANSLATIONS: ReadonlyArray<[pattern: string | RegExp, text: string]> = [
  [
    API_MESSAGES.invalidCredentials,
    'Las credenciales no son válidas o el acceso está bloqueado temporalmente. Verifica tu correo y contraseña.',
  ],
  [
    'The account is not active yet: set your password with the link sent to your email.',
    'Tu cuenta aún no está activa: define tu contraseña con el enlace que enviamos a tu correo.',
  ],
  [
    'The account is deactivated.',
    'La cuenta está desactivada. Comunícate con el administrador de la plataforma.',
  ],
  [API_MESSAGES.invalidLink, 'El enlace no es válido o ya venció.'],
  ['A user with this email already exists.', 'Ya existe un usuario con este correo.'],
  ['An institution with this name already exists.', 'Ya existe una institución con ese nombre.'],
  ['Institution name is required.', 'El nombre de la institución es obligatorio.'],
  [
    /Institution name cannot exceed \d+ characters\./,
    'El nombre de la institución es demasiado largo.',
  ],
  [
    /Institution acronym cannot exceed \d+ characters\./,
    'Las siglas de la institución son demasiado largas.',
  ],
  ['The institution is already inactive.', 'La institución ya está desactivada.'],
  ['The institution is already active.', 'La institución ya está activa.'],
  ['The institution does not exist.', 'La institución no existe.'],
  [
    'The institution is inactive and cannot receive new events.',
    'La institución está desactivada y no puede recibir ferias nuevas.',
  ],
  ['You cannot deactivate your own account.', 'No puedes desactivar tu propia cuenta.'],
  ['The account is already deactivated.', 'La cuenta ya está desactivada.'],
  ['Only a deactivated account can be activated.', 'Solo se puede activar una cuenta desactivada.'],
  [
    /The user already has the \w+ role in this event\./,
    'El usuario ya tiene ese rol en esta feria.',
  ],
  // Team of a fair (coordinator): global role and the roles that can be taken out.
  [
    'Coordinator is a global role: it is not assigned per event.',
    'El coordinador es un rol global: lo nombra el administrador y no se asigna por feria.',
  ],
  [
    'Only the Teacher and Jury roles can be removed.',
    'Solo se pueden quitar los roles de profesor y de jurado.',
  ],
  [
    'This teacher has students or works to review and cannot be removed.',
    'Este profesor tiene estudiantes o trabajos por revisar y no se puede quitar.',
  ],
  [
    'This jury member has already scored works and cannot be removed.',
    'Este jurado ya calificó trabajos y no se puede quitar.',
  ],
  ['The user does not have that role in this event.', 'Esa persona no tiene ese rol en la feria.'],
  [
    'Sign in with the invited account to accept this invitation.',
    'Inicia sesión con la cuenta invitada para aceptar esta invitación.',
  ],
  ['This invitation was sent to a different email.', 'Esta invitación se envió a otro correo.'],
  ['This invitation has expired.', 'Esta invitación venció.'],
  [/This invitation is no longer pending \(\w+\)\./, 'Esta invitación ya no está pendiente.'],
  ['Invitation not found.', 'No encontramos la invitación.'],
  [
    'Only a teacher of the event can send invitations.',
    'Solo un profesor de la feria puede enviar invitaciones.',
  ],
  [
    'A teacher can only invite students (participants) or guests (attendees).',
    'Solo puedes invitar estudiantes participantes o invitados.',
  ],
  ['Event not found.', 'No encontramos la feria.'],
  ['Name is required.', 'El nombre de la feria es obligatorio.'],
  [
    /An event in state \w+ cannot be published\./,
    'Solo una feria en configuración se puede publicar.',
  ],
  // Required stages (backend PR #38).
  [
    /The event cannot be published without its required stages: [^.]*\./,
    'Para publicar la feria, programa con fechas todas sus etapas obligatorias.',
  ],
  [
    'A required stage cannot be removed from a published event.',
    'Una feria publicada no puede quedarse sin una etapa obligatoria.',
  ],
  [
    /An event in state \w+ cannot be closed\./,
    'Solo una feria publicada o en curso se puede cerrar.',
  ],
  // Cancel and archive (asked of the backend; not there yet).
  [
    /An event in state \w+ cannot be cancelled\./,
    'Solo una feria en configuración, publicada o en curso se puede cancelar.',
  ],
  ['A cancellation reason is required.', 'Escribe el motivo de la cancelación.'],
  [
    /The cancellation reason can have at most (\d+) characters\./,
    'El motivo puede tener hasta $1 caracteres.',
  ],
  ['Only a closed event can be archived.', 'Solo una feria cerrada se puede archivar.'],
  // What a fair that is not live refuses (also asked of the backend).
  [
    /An event in state \w+ does not accept works\./,
    'En su estado actual, esta feria no recibe trabajos ni cambios en ellos.',
  ],
  ['The reception stage has not started yet.', 'La recepción de trabajos todavía no ha abierto.'],
  [
    /An event in state \w+ does not accept reviews\./,
    'En su estado actual, esta feria ya no admite revisiones.',
  ],
  [
    /An event in state \w+ does not accept invitations\./,
    'En su estado actual, esta feria ya no admite invitaciones.',
  ],
  [
    /The stages of an event in state \w+ cannot be rescheduled\./,
    'Las etapas de una feria cerrada o cancelada ya no se pueden cambiar.',
  ],
  ['A stage must end after it starts.', 'La etapa debe terminar después de empezar.'],
  [/The \w+ stage appears more than once\./, 'Una etapa aparece dos veces en los cambios.'],
  // The rules between stages (`AcademicEvent.EnsureValidTimeline`), e.g. "Call.end must be on or
  // before Admission.end." The screen already explains each broken rule under the timeline.
  [
    /\b\w+\.(?:start|end) must .*?\b\w+\.(?:start|end)\b[^.]*\./,
    'La línea de tiempo tiene fechas que no cumplen las reglas de la feria. Corrige primero las etapas marcadas con conflicto.',
  ],
  ['Capacity must be at least one.', 'El cupo debe ser de al menos 1.'],
  [
    /The capacity cannot be lower than the (\d+) people already registered\./,
    'El cupo no puede ser menor que las $1 personas ya inscritas.',
  ],
  ['User not found.', 'No encontramos el usuario.'],
  ['Full name is required.', 'El nombre completo es obligatorio.'],
  [
    'Full name cannot exceed 200 characters.',
    'El nombre completo no puede superar 200 caracteres.',
  ],
  ['Email is required.', 'El correo es obligatorio.'],
  ['Email is not valid.', 'El correo no es válido.'],
  ['Phone number is not valid.', 'El teléfono no es válido.'],
  ['Birth date cannot be in the future.', 'La fecha de nacimiento no puede ser futura.'],
  ['Guardian email is not valid.', 'El correo del acudiente no es válido.'],
  ['Password is required.', 'La contraseña es obligatoria.'],
  // Registrations and QR attendance (scan results arrive as `message`, not as an error).
  [API_MESSAGES.notRegistered, 'Aún no estás inscrito en esta feria.'],
  [
    /An event in state \w+ does not accept registrations or attendance\./,
    'Esta feria no está abierta a inscripciones ni asistencia en este momento.',
  ],
  [
    'Only a coordinator or teacher of the event can see its registrations and take attendance.',
    'Solo un coordinador o un profesor de la feria puede ver las inscripciones y tomar asistencia.',
  ],
  ['QR token is required.', 'El QR leído no tiene contenido.'],
  [
    'This QR code is not registered for this event.',
    'Este QR no corresponde a ninguna inscripción de esta feria.',
  ],
  ['This registration was cancelled.', 'Esta inscripción fue cancelada.'],
  ['This person already entered.', 'Esta persona ya ingresó.'],
  ['Attendance registered.', 'Asistencia registrada.'],
  ['The event is full: there are no seats left.', 'Esta feria ya no tiene cupos disponibles.'],
  [
    'This event does not have a Registration stage, so attendees cannot register.',
    'Esta feria no tiene la etapa «Inscripciones», así que no admite inscripciones de asistentes.',
  ],
  ['The Registration stage is over.', 'Las inscripciones de esta feria ya cerraron.'],
  ['The Registration stage has not started yet.', 'Las inscripciones todavía no abren.'],
  [
    'The admission stage is over.',
    'La etapa de admisión terminó: ya no se pueden abrir ni decidir revisiones.',
  ],
  [
    /An event in state \w+ does not accept the final version\./,
    'Esta feria ya no recibe la versión final.',
  ],
  [
    'A super admin cannot register as an attendee or get an attendance QR.',
    'El administrador no puede inscribirse como asistente ni tener QR de ingreso.',
  ],
  // Works and reviews.
  ['Work not found.', 'No encontramos el trabajo.'],
  [
    'A work can only be edited while it is a draft.',
    'Solo puedes cambiar los adjuntos mientras el trabajo está en Borrador.',
  ],
  ['Only a draft can be submitted.', 'Solo un trabajo en Borrador se puede enviar.'],
  [
    'A work needs at least one artifact to be submitted.',
    'Agrega al menos un adjunto antes de enviar el trabajo.',
  ],
  [
    'A work in review can no longer be withdrawn.',
    'El trabajo ya está en revisión: no se puede retirar ni reemplazar.',
  ],
  [
    /A work in state \w+ cannot be withdrawn\./,
    'En su estado actual el trabajo no se puede retirar.',
  ],
  [
    /The call is closed: the submission deadline was [^.]*\./,
    'La convocatoria está cerrada: ya pasó la fecha límite de envío.',
  ],
  [
    /The link must be a full http or https address.*/,
    'El enlace debe ser una dirección completa que empiece por http:// o https://.',
  ],
  ['Send either a link or a file.', 'Envía un enlace o un archivo.'],
  ['Title is required.', 'El título es obligatorio.'],
  ['Only the author can manage this work.', 'Solo el autor puede gestionar este trabajo.'],
  [
    /The file format is not allowed\. Allowed formats: .*\.pdf\./,
    'El formato del archivo no está permitido. Solo se aceptan archivos PDF.',
  ],
  [
    /The file exceeds the maximum size of (\d+) MB\./,
    'El archivo supera el tamaño máximo de $1 MB.',
  ],
  ['Only a submitted work can enter review.', 'Solo un trabajo enviado puede pasar a revisión.'],
  [
    'Only the professor assigned to this work can review it.',
    'Solo el profesor asignado puede revisar este trabajo.',
  ],
  ['The work is not in review.', 'El trabajo no está en revisión.'],
  [
    'Feedback is required unless the work is approved.',
    'La retroalimentación es obligatoria si el trabajo no se aprueba.',
  ],
  [
    'The decision must be Approved, SendBack or Rejected.',
    'Elige una decisión: aprobar, devolver para corregir o rechazar.',
  ],
  [
    'Sending a work back requires observations.',
    'Escribe la retroalimentación para devolver el trabajo.',
  ],
  [
    'The reception stage is over, so the work can no longer be sent back for correction: approve or reject it.',
    'La recepción de trabajos ya cerró: el trabajo ya no se puede devolver para corregir. Apruébalo o recházalo.',
  ],
  [
    /An attempt can have at most (\d+) files or links\./,
    'Cada intento admite como máximo $1 adjuntos (archivos o enlaces).',
  ],
  // Final version, event report and certificates (backend PR #11).
  [
    'The final version can only be submitted once the work is approved.',
    'Solo puedes entregar la versión final cuando el trabajo esté aprobado.',
  ],
  ['The final version was already submitted.', 'La versión final ya fue entregada.'],
  ['The report content is required.', 'Escribe el contenido del informe.'],
  ['The report is empty.', 'Escribe el contenido del informe.'],
  ['The report is too large.', 'El informe es demasiado grande. Reduce el tamaño de las imágenes.'],
  [
    'The event report has not been generated yet.',
    'El informe de esta feria todavía no se ha guardado.',
  ],
  [
    /An event in state \w+ cannot be closed\./,
    'Esta feria no se puede cerrar en su estado actual.',
  ],
  [
    'Certificates are available once the event has finished.',
    'Los certificados se pueden descargar cuando la feria termina.',
  ],
  [
    'An attendance certificate requires having attended the event.',
    'Para el certificado de asistencia debes haber registrado tu ingreso con el QR.',
  ],
  [
    'A participation certificate requires a work with its final version delivered.',
    'Para el certificado de participación debes entregar la versión final de tu trabajo.',
  ],
  [
    /Passwords must be at least (\d+) characters\./,
    'La contraseña debe tener al menos $1 caracteres.',
  ],
  [
    'Passwords must have at least one non alphanumeric character.',
    'La contraseña debe incluir al menos un símbolo.',
  ],
  [
    "Passwords must have at least one digit ('0'-'9').",
    'La contraseña debe incluir al menos un número.',
  ],
  [
    "Passwords must have at least one lowercase ('a'-'z').",
    'La contraseña debe incluir al menos una minúscula.',
  ],
  [
    "Passwords must have at least one uppercase ('A'-'Z').",
    'La contraseña debe incluir al menos una mayúscula.',
  ],
  // HU-023: evaluation questions and answers.
  ['Criterion text is required.', 'Escribe el texto de cada pregunta.'],
  [
    'The scale maximum must be greater than the minimum.',
    'El valor más alto de la escala debe ser mayor que el más bajo.',
  ],
  [
    'The value is outside the criterion scale.',
    'Una respuesta está fuera de la escala de su pregunta.',
  ],
  [
    'The evaluation can no longer be changed.',
    'Las preguntas ya no se pueden cambiar: ya tienen respuestas.',
  ],
  [
    'Only a coordinator or teacher of the event can manage its evaluation.',
    'Solo un coordinador o un profesor de la feria puede definir sus preguntas de evaluación.',
  ],
  [
    'The evaluation stage is not open.',
    'La etapa de evaluación no está abierta: solo se puede evaluar mientras dura.',
  ],
  // Old fairs without an Evaluation stage with dates are evaluated once they close.
  [
    'The evaluation opens when the event is closed.',
    'La evaluación de esta feria se abre cuando la feria se cierra.',
  ],
  [
    'Only people who attended the event can evaluate its works.',
    'Solo quienes asistieron a la feria pueden evaluar sus trabajos.',
  ],
  ['You cannot evaluate your own work.', 'No puedes evaluar tu propio trabajo.'],
  ['Answer at least one question.', 'Responde al menos una pregunta para guardar tu evaluación.'],
  [
    'The answer does not match the question type.',
    'Una respuesta no corresponde al tipo de su pregunta.',
  ],
  // Jury scoring (HU-024). "The evaluation stage is not open." and "You cannot evaluate your own
  // work." are shared with the attendees' evaluation, above.
  ['The score is required.', 'Elige una calificación.'],
  ['The score must be between 1 and 10.', 'La calificación va de 1 a 10.'],
  [
    'Only a jury member of the event can score its works.',
    'Solo el jurado de la feria puede calificar sus trabajos.',
  ],
  ['This work cannot be evaluated.', 'Este trabajo no se puede calificar.'],
  ['You cannot score a work you reviewed.', 'No puedes calificar un trabajo que revisaste.'],
  // Certificate template (HU-062); `certificate-template-rules.ts` gives the same text before sending.
  ['The certificate title is required.', 'El título del certificado es obligatorio.'],
  ['The certificate body is required.', 'El texto del certificado es obligatorio.'],
  [
    /The certificate title can have at most (\d+) characters\./,
    'El título del certificado puede tener hasta $1 caracteres.',
  ],
  [
    /The certificate body can have at most (\d+) characters\./,
    'El texto del certificado puede tener hasta $1 caracteres.',
  ],
  [
    /The certificate signer name can have at most (\d+) characters\./,
    'El nombre del firmante puede tener hasta $1 caracteres.',
  ],
  [
    /The certificate signer role can have at most (\d+) characters\./,
    'El cargo del firmante puede tener hasta $1 caracteres.',
  ],
  [
    /The placeholder (\{[^{}]*\}) is not known\./,
    'El marcador $1 no es válido. Usa {nombre}, {feria}, {tipo} o {fecha}.',
  ],
  ['Send at least one stage.', 'Agrega al menos una etapa para guardar el cronograma.'],
  ['A title is required.', 'El título del trabajo es obligatorio.'],
  [
    'The event has no evaluation.',
    'Esta feria todavía no tiene preguntas de evaluación, así que no hay nada que responder.',
  ],
];

const DEFAULT_MESSAGE = 'No pudimos completar la solicitud. Intenta de nuevo.';

interface ProblemDetails {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]>;
}

/** Raw `detail` of a ProblemDetails response, or `null` when there is none. */
export function apiErrorDetail(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as ProblemDetails | null;
  return typeof body?.detail === 'string' && body.detail ? body.detail : null;
}

/** 429: the backend limits open sign-up to 10 accounts per hour from the same network. */
export function isRateLimited(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 429;
}

export function isApiMessage(error: unknown, message: string): boolean {
  return apiErrorDetail(error)?.startsWith(message) ?? false;
}

export function translateApiMessage(detail: string): string {
  return TRANSLATIONS.reduce(
    (text, [pattern, translation]) => text.replace(pattern, translation),
    detail,
  );
}

/** User-facing (Spanish) message for any error coming from the API. */
export function apiErrorMessage(error: unknown, fallback = DEFAULT_MESSAGE): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return 'No hay conexión con el servidor. Verifica tu red e intenta de nuevo.';
  }
  if (error.status === 429) {
    return 'Hiciste demasiados intentos desde esta red. Intenta de nuevo más tarde.';
  }

  const detail = apiErrorDetail(error);
  if (detail) {
    return translateApiMessage(detail);
  }

  // ASP.NET model-binding errors (e.g. a malformed id) come as `errors` without `detail`.
  if ((error.error as ProblemDetails | null)?.errors) {
    return 'Algunos datos no tienen el formato esperado. Revisa la información e intenta de nuevo.';
  }
  if (error.status === 403) {
    return 'No tienes permisos para realizar esta acción.';
  }
  if (error.status === 404) {
    return 'No encontramos el recurso solicitado.';
  }
  return fallback;
}
