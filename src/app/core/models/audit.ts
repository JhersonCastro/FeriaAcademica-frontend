/**
 * One row of the audit log (`GET /api/audit-logs`, super admin): who did what and how it ended.
 * Only writes and logins are recorded, never bodies, emails or passwords; reads (GET) are not.
 */
export interface AuditLogDto {
  id: string;
  /** UTC instant. */
  at: string;
  /** `null` for a request without a session, such as a failed login. */
  userId: string | null;
  /** `null` when there is no user or the account no longer exists. */
  userName: string | null;
  method: string;
  /** The route of the endpoint, as a template: `api/events/{id:guid}/roles`. */
  route: string;
  /** The controller: `Auth`, `Events`, `Works`... */
  resource: string;
  /** The id the request acted on, when it had one. */
  resourceId: string | null;
  /** `400` or more means the attempt was rejected. */
  statusCode: number;
}

/** What the page filters by; `''` means "no filter". Dates are `yyyy-mm-dd`, Colombia's days. */
export interface AuditFilters {
  userId: string;
  resource: string;
  method: string;
  from: string;
  to: string;
}

/** What goes to the backend: the filters, with the dates already as UTC instants, and the page. */
export interface AuditQuery {
  userId?: string;
  resource?: string;
  method?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}
