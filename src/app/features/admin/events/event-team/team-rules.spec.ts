import { EventRoleMember } from '../../../../core/models/user';
import { matchesFilter, memberCounts, teamMembers } from './team-rules';

function member(
  fullName: string,
  role: EventRoleMember['role'],
  userId = fullName,
): EventRoleMember {
  return { userId, fullName, email: `${userId}@test.edu.co`, role };
}

const ROWS: EventRoleMember[] = [
  member('Mónica Restrepo', 'Jury'),
  member('Diana Cerón', 'Teacher'),
  member('Estudiante', 'Participant'),
  member('Andrés Ramírez', 'Teacher'),
  member('Invitado', 'Attendee'),
  member('Julián Jurado', 'Jury'),
];

describe('team rules', () => {
  it('keeps only teachers and jury members, teachers first and each group by name', () => {
    expect(teamMembers(ROWS).map((row) => row.fullName)).toEqual([
      'Andrés Ramírez',
      'Diana Cerón',
      'Julián Jurado',
      'Mónica Restrepo',
    ]);
  });

  it('does not modify the list it is given', () => {
    const copy = [...ROWS];
    teamMembers(ROWS);
    expect(ROWS).toEqual(copy);
  });

  it('keeps a person with two roles once per role', () => {
    const both = [member('Ana', 'Teacher', 'u1'), member('Ana', 'Jury', 'u1')];
    expect(teamMembers(both)).toHaveLength(2);
  });

  it('filters by role', () => {
    const team = teamMembers(ROWS);
    expect(team.filter((row) => matchesFilter(row, 'all'))).toHaveLength(4);
    expect(team.filter((row) => matchesFilter(row, 'Teacher')).map((row) => row.role)).toEqual([
      'Teacher',
      'Teacher',
    ]);
    expect(team.filter((row) => matchesFilter(row, 'Jury'))).toHaveLength(2);
  });

  it('counts what each filter shows', () => {
    expect(memberCounts(teamMembers(ROWS))).toEqual({ all: 4, Teacher: 2, Jury: 2 });
    expect(memberCounts([])).toEqual({ all: 0, Teacher: 0, Jury: 0 });
  });
});
