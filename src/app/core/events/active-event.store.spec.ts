import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EventRoleAssignment, UserDto } from '../models/user';
import { AuthService } from '../auth/auth.service';
import { ActiveEventStore, groupRolesByEvent } from './active-event.store';
import { EventSummary } from './events.service';

const FIET = { eventId: 'e-fiet', eventName: 'FIET 2026' };
const OTHER = { eventId: 'e-other', eventName: 'Feria Empresarial' };

function userWith(eventRoles: EventRoleAssignment[], isCoordinator = false): UserDto {
  return {
    id: 'u1',
    email: 'user@test.edu.co',
    fullName: 'Usuario',
    phoneNumber: null,
    birthDate: null,
    guardianName: null,
    guardianEmail: null,
    isSuperAdmin: false,
    isCoordinator,
    status: 'Active',
    createdAt: '2026-10-01T00:00:00Z',
    eventRoles,
  };
}

function summary(id: string, name: string): EventSummary {
  return {
    id,
    institutionId: 'i1',
    name,
    status: 'Published',
    startDate: null,
    endDate: null,
    capacity: null,
    registered: 0,
    availableSeats: null,
    submissionDeadline: null,
  };
}

describe('groupRolesByEvent', () => {
  it('groups the roles of each event', () => {
    const events = groupRolesByEvent([
      { ...FIET, role: 'Teacher' },
      { ...OTHER, role: 'Participant' },
      { ...FIET, role: 'Jury' },
    ]);
    expect(events).toEqual([
      { ...FIET, roles: ['Teacher', 'Jury'] },
      { ...OTHER, roles: ['Participant'] },
    ]);
  });

  it('ignores the old per-event Coordinator rows', () => {
    const events = groupRolesByEvent([
      { ...FIET, role: 'Coordinator' },
      { ...FIET, role: 'Jury' },
      { ...OTHER, role: 'Coordinator' },
    ]);
    expect(events).toEqual([{ ...FIET, roles: ['Jury'] }]);
  });
});

describe('ActiveEventStore', () => {
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => http.verify());

  function signIn(user: UserDto): void {
    auth.login({ email: user.email, password: 'UnaClaveSegura1!', remember: false }).subscribe();
    http.expectOne('/api/auth/login').flush(user);
  }

  it('lists only the fairs where the person has a role', () => {
    const store = TestBed.inject(ActiveEventStore);
    signIn(userWith([{ ...FIET, role: 'Teacher' }]));
    TestBed.tick();

    expect(store.events().map((event) => event.eventId)).toEqual(['e-fiet']);
    expect(store.activeEvent()?.eventId).toBe('e-fiet');
  });

  it('gives the coordinator every fair, with the roles they hold in each', () => {
    const store = TestBed.inject(ActiveEventStore);
    signIn(
      userWith(
        [
          { ...OTHER, role: 'Jury' },
          { ...FIET, role: 'Coordinator' },
        ],
        true,
      ),
    );
    TestBed.tick();
    http
      .expectOne('/api/events')
      .flush([summary('e-fiet', 'FIET 2026'), summary('e-other', 'Feria Empresarial')]);

    expect(store.events()).toEqual([
      { eventId: 'e-fiet', eventName: 'FIET 2026', roles: [] },
      { eventId: 'e-other', eventName: 'Feria Empresarial', roles: ['Jury'] },
    ]);
  });

  it('does not ask for the fairs when the person is not a coordinator', () => {
    const store = TestBed.inject(ActiveEventStore);
    signIn(userWith([]));
    TestBed.tick();

    expect(store.events()).toEqual([]);
    http.expectNone('/api/events');
  });

  it('asks again for the fairs on refresh, so a new one shows up', () => {
    const store = TestBed.inject(ActiveEventStore);
    signIn(userWith([], true));
    TestBed.tick();
    http.expectOne('/api/events').flush([summary('e-fiet', 'FIET 2026')]);
    expect(store.events()).toHaveLength(1);

    store.refresh();
    TestBed.tick();
    http
      .expectOne('/api/events')
      .flush([summary('e-fiet', 'FIET 2026'), summary('e-new', 'Feria nueva')]);
    expect(store.events().map((event) => event.eventName)).toEqual(['FIET 2026', 'Feria nueva']);
  });

  it('remembers the chosen fair', () => {
    const store = TestBed.inject(ActiveEventStore);
    signIn(
      userWith([
        { ...FIET, role: 'Teacher' },
        { ...OTHER, role: 'Teacher' },
      ]),
    );
    TestBed.tick();

    store.select('e-other');
    expect(store.activeEvent()?.eventId).toBe('e-other');
    expect(localStorage.getItem('feria.activeEventId')).toBe('e-other');
  });
});
