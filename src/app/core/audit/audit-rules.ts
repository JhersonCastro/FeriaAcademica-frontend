import { zoneToIso } from '../events/stage-plan';
import { AuditFilters, AuditLogDto, AuditQuery } from '../models/audit';

/** Rows per page the screen asks for (the backend allows up to 100). */
export const AUDIT_PAGE_SIZE = 20;

/** The controllers whose actions are recorded: what the "Recurso" filter offers. */
export const AUDIT_RESOURCES = [
  'Attendance',
  'Auth',
  'Evaluation',
  'Events',
  'Institutions',
  'Invitations',
  'Jury',
  'Notifications',
  'Reviews',
  'Users',
  'Works',
] as const;

/** Reads are not recorded, so these are all the methods there can be. */
export const AUDIT_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const;

export const EMPTY_FILTERS: AuditFilters = {
  userId: '',
  resource: '',
  method: '',
  from: '',
  to: '',
};

export function hasFilters(filters: AuditFilters): boolean {
  return Object.values(filters).some((value) => value !== '');
}

/** Colour of the method chip: creating is blue, editing is amber and deleting is red. */
export function methodChip(method: string): string {
  switch (method.toUpperCase()) {
    case 'POST':
      return 'chip--info';
    case 'PUT':
    case 'PATCH':
      return 'chip--warning';
    case 'DELETE':
      return 'chip--danger';
    default:
      return 'chip--neutral';
  }
}

/** What the method means, for a tooltip and for screen readers. */
export function methodMeaning(method: string): string {
  switch (method.toUpperCase()) {
    case 'POST':
      return 'Crear o ejecutar una acción';
    case 'PUT':
    case 'PATCH':
      return 'Editar';
    case 'DELETE':
      return 'Eliminar';
    default:
      return method;
  }
}

/** How a status code reads in the table: the codes of 400 or more are attempts that did not go through. */
export interface StatusView {
  label: string;
  chip: string;
  rejected: boolean;
}

export function statusView(code: number): StatusView {
  if (code >= 500) {
    return { label: `${code} · Error`, chip: 'chip--danger', rejected: true };
  }
  if (code >= 400) {
    return { label: `${code} · Rechazado`, chip: 'chip--danger', rejected: true };
  }
  return { label: String(code), chip: 'chip--success', rejected: false };
}

/** Who did it: the name, or why there is none. */
export function userLabel(item: Pick<AuditLogDto, 'userId' | 'userName'>): string {
  if (item.userName) {
    return item.userName;
  }
  return item.userId ? 'Cuenta eliminada' : 'Anónimo (sin sesión)';
}

/** `api/events/{id:guid}/roles` as `api/events/{id}/roles`: the constraint is noise to the reader. */
export function routeLabel(route: string): string {
  return route.replace(/\{(\w+)(?::[^}]*)?\}/g, '{$1}');
}

/** The first characters of an id, enough to tell two apart. */
export function shortId(id: string): string {
  return `${id.slice(0, 8)}…`;
}

function nextDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** Why the dates cannot be used, or `null`. */
export function filtersError(filters: Pick<AuditFilters, 'from' | 'to'>): string | null {
  return filters.from && filters.to && filters.from > filters.to
    ? 'La fecha «Desde» no puede ser posterior a «Hasta».'
    : null;
}

/**
 * What to ask the backend. The days are Colombia's, from its first minute to its last, sent as UTC
 * instants so the backend does not have to guess a zone.
 */
export function toAuditQuery(
  filters: AuditFilters,
  page: number,
  pageSize: number = AUDIT_PAGE_SIZE,
): AuditQuery {
  const query: AuditQuery = { page, pageSize };
  if (filters.userId) query.userId = filters.userId;
  if (filters.resource) query.resource = filters.resource;
  if (filters.method) query.method = filters.method;
  const from = filters.from ? zoneToIso(filters.from, '00:00') : null;
  if (from) query.from = from;
  const nextStart = filters.to ? zoneToIso(nextDay(filters.to), '00:00') : null;
  if (nextStart) query.to = new Date(new Date(nextStart).getTime() - 1).toISOString();
  return query;
}

export function totalPages(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * The page buttons: the first, the last and the ones around the current one, with "…" where pages
 * are skipped (a gap of a single page shows that page instead).
 */
export function pageWindow(current: number, last: number): (number | '…')[] {
  if (last < 1) {
    return [];
  }
  const pages = new Set<number>([1, last, current - 1, current, current + 1]);
  if (current <= 2) {
    pages.add(2);
    pages.add(3);
  }
  if (current >= last - 1) {
    pages.add(last - 1);
    pages.add(last - 2);
  }
  const sorted = [...pages].filter((page) => page >= 1 && page <= last).sort((a, b) => a - b);
  const items: (number | '…')[] = [];
  sorted.forEach((page, index) => {
    if (index > 0) {
      const gap = page - sorted[index - 1];
      if (gap === 2) {
        items.push(page - 1);
      } else if (gap > 2) {
        items.push('…');
      }
    }
    items.push(page);
  });
  return items;
}
