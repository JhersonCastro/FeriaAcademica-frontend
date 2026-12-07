/**
 * A role held in one event. `Coordinator` is no longer assigned per event (the coordinator is a
 * global role now), but the rows that existed before stay in `eventRoles`: the UI ignores them.
 */
export type EventRole = 'Coordinator' | 'Teacher' | 'Jury' | 'Participant' | 'Attendee';

/** The roles a coordinator hands out from the team of a fair. */
export type TeamRole = 'Teacher' | 'Jury';

export type UserStatus = 'Pending' | 'Active' | 'Inactive';

/** Role filter accepted by `GET /api/users`: a global role (super admin, coordinator) or an event role. */
export type UserRoleFilter = 'SuperAdmin' | EventRole;

export interface EventRoleAssignment {
  eventId: string;
  eventName: string;
  role: EventRole;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  /** `yyyy-MM-dd` */
  birthDate: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
  isSuperAdmin: boolean;
  /** Global role: runs every fair (stages, team, dashboard, report, certificate template). */
  isCoordinator: boolean;
  status: UserStatus;
  createdAt: string;
  eventRoles: EventRoleAssignment[];
}

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  isCoordinator: boolean;
  status: UserStatus;
  roles: string[];
}

/** `GET /api/events/{id}/roles`: one row per person and role (someone with two roles appears twice). */
export interface EventRoleMember {
  userId: string;
  fullName: string;
  email: string;
  role: EventRole;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface UserListQuery {
  search: string;
  role: UserRoleFilter | '';
  status: UserStatus | '';
  page: number;
  pageSize: number;
}

export interface LoginRequest {
  email: string;
  password: string;
  remember: boolean;
}

/** `POST /api/auth/register`: open sign-up; the account is active, has no roles and is not signed in. */
export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
}

export interface ResetPasswordRequest {
  userId: string;
  token: string;
  newPassword: string;
}

export interface UpdateProfileRequest {
  fullName: string;
  phoneNumber: string | null;
  birthDate: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
}

export interface UpdateUserRequest extends UpdateProfileRequest {
  email: string;
}

export interface CreateUserRequest {
  email: string;
  fullName: string;
  phoneNumber: string | null;
}

export interface AssignEventRoleRequest {
  userId: string;
  role: TeamRole;
}

export interface CreatedResource {
  id: string;
}
