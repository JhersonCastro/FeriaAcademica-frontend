import { EventRoleMember, TeamRole } from '../../../../core/models/user';

/** What the list of the team shows: everybody, only the teachers or only the jury. */
export type TeamFilter = 'all' | TeamRole;

const TEAM_ROLE_NAMES: readonly string[] = ['Teacher', 'Jury'];

/**
 * The people the team page is about: teachers and jury members. The roles of participants and
 * attendees come from invitations and are not handed out here.
 */
export function teamMembers(members: readonly EventRoleMember[]): EventRoleMember[] {
  return members
    .filter((member) => TEAM_ROLE_NAMES.includes(member.role))
    .sort(
      (a, b) =>
        TEAM_ROLE_NAMES.indexOf(a.role) - TEAM_ROLE_NAMES.indexOf(b.role) ||
        a.fullName.localeCompare(b.fullName, 'es'),
    );
}

export function matchesFilter(member: EventRoleMember, filter: TeamFilter): boolean {
  return filter === 'all' || member.role === filter;
}

/** How many rows each filter would show, for the numbers on the filter buttons. */
export function memberCounts(members: readonly EventRoleMember[]): Record<TeamFilter, number> {
  return {
    all: members.length,
    Teacher: members.filter((member) => member.role === 'Teacher').length,
    Jury: members.filter((member) => member.role === 'Jury').length,
  };
}
