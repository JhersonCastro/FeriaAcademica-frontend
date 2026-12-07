import { StageType } from '../events/events.service';
import { InvitationRole } from './invitation';
import { EventRole, TeamRole, UserRoleFilter, UserStatus } from './user';

/** The roles a person can hold inside one fair. The coordinator is global, so it is not one of them. */
export const EVENT_ROLES: readonly EventRole[] = ['Teacher', 'Jury', 'Participant', 'Attendee'];

/** What a coordinator hands out from the team of a fair. */
export const TEAM_ROLES: readonly TeamRole[] = ['Teacher', 'Jury'];

export const EVENT_ROLE_LABELS: Record<EventRole, string> = {
  Coordinator: 'Coordinador',
  Teacher: 'Profesor',
  Jury: 'Jurado',
  Participant: 'Estudiante participante',
  Attendee: 'Invitado',
};

export const INVITATION_ROLES: readonly InvitationRole[] = ['Participant', 'Attendee'];

export const USER_STATUSES: readonly UserStatus[] = ['Pending', 'Active', 'Inactive'];

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  Pending: 'Pendiente',
  Active: 'Activa',
  Inactive: 'Inactiva',
};

/** `Coordinator` here is the global role: `GET /api/users?role=Coordinator` filters by it. */
export const ROLE_FILTERS: readonly UserRoleFilter[] = [
  'SuperAdmin',
  'Coordinator',
  ...EVENT_ROLES,
];

/** The global role `SuperAdmin` of the API is called "Administrador" on screen. */
const SUPER_ADMIN_LABEL = 'Administrador';

/** Spanish label for a global or event role name as returned by the API. */
export function roleLabel(role: string): string {
  if (role === 'SuperAdmin') {
    return SUPER_ADMIN_LABEL;
  }
  return EVENT_ROLE_LABELS[role as EventRole] ?? role;
}

export function userStatusLabel(status: string): string {
  return USER_STATUS_LABELS[status as UserStatus] ?? status;
}

export const STAGE_TYPES: readonly StageType[] = [
  'Configuration',
  'Call',
  'Nomination',
  'Reception',
  'Admission',
  'Registration',
  'Event',
  'Evaluation',
  'Results',
  'Publication',
];

export const STAGE_LABELS: Record<StageType, string> = {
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

/** What each stage is for, shown under its name in the list of stages of a fair. */
export const STAGE_DESCRIPTIONS: Record<StageType, string> = {
  Configuration: 'Reglas y datos base de la feria',
  Call: 'Se abre la invitación a participar',
  Nomination: 'Los profesores nominan trabajos',
  Reception: 'Se crean y envían los trabajos',
  Admission: 'Se admiten los trabajos recibidos',
  Registration: 'Se inscriben asistentes y participantes',
  Event: 'Se realiza la feria y se exponen los trabajos',
  Evaluation: 'Los revisores califican los trabajos',
  Results: 'Se calculan y revisan los resultados',
  Publication: 'Se publican resultados y certificados',
};

const EVENT_STATUS_LABELS: Record<string, string> = {
  Configuration: 'En configuración',
  Published: 'Publicada',
  InProgress: 'En curso',
  Closed: 'Cerrada',
  Archived: 'Archivada',
  Cancelled: 'Cancelada',
};

export function eventStatusLabel(status: string): string {
  return EVENT_STATUS_LABELS[status] ?? status;
}
