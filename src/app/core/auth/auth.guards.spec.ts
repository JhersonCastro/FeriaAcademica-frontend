import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { routes } from '../../app.routes';
import { EventRoleAssignment, UserDto } from '../models/user';
import {
  anyEventRoleGuard,
  attendanceStaffGuard,
  coordinatorGuard,
  evaluationEditorGuard,
  superAdminGuard,
} from './auth.guards';
import { AuthService } from './auth.service';

const FIET = { eventId: 'a63bf327-3596-4738-a133-7dbd0cd58d0f', eventName: 'FIET 2026' };
const OTHER = { eventId: '0b3a8c0e-9f0c-4f7e-8d57-3f4b2a3d9c11', eventName: 'Feria Empresarial' };

function userWith(
  eventRoles: EventRoleAssignment[],
  { isSuperAdmin = false, isCoordinator = false } = {},
): UserDto {
  return {
    id: '5e3c0d52-6d1a-4a8e-9a3e-1f6f3d0b7a10',
    email: 'user@test.edu.co',
    fullName: 'Usuario de prueba',
    phoneNumber: null,
    birthDate: null,
    guardianName: null,
    guardianEmail: null,
    isSuperAdmin,
    isCoordinator,
    status: 'Active',
    createdAt: '2026-10-01T00:00:00Z',
    eventRoles,
  };
}

describe('role guards', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  function signIn(user: UserDto): void {
    auth.login({ email: user.email, password: 'UnaClaveSegura1!', remember: false }).subscribe();
    http.expectOne('/api/auth/login').flush(user);
  }

  function run(guard: CanActivateFn): unknown {
    return TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  /** Runs a guard that reads `:eventId` from the route. */
  function runForEvent(guard: CanActivateFn, eventId: string): unknown {
    return TestBed.runInInjectionContext(() =>
      guard(
        { paramMap: convertToParamMap({ eventId }) } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ),
    );
  }

  function redirectTo(result: unknown): string {
    return router.serializeUrl(result as UrlTree);
  }

  /** The guard the route table really declares for a section of the signed-in area. */
  function declaredGuard(path: string): CanActivateFn {
    const route = routes.flatMap((r) => r.children ?? []).find((r) => r.path === path);
    expect(route?.canActivate).toHaveLength(1);
    return route!.canActivate![0] as CanActivateFn;
  }

  describe('anyEventRoleGuard', () => {
    it('lets in whoever holds the role in any event, not only in the first one', () => {
      signIn(
        userWith([
          { ...FIET, role: 'Teacher' },
          { ...OTHER, role: 'Participant' },
        ]),
      );
      expect(run(anyEventRoleGuard('Participant'))).toBe(true);
      expect(run(anyEventRoleGuard('Teacher'))).toBe(true);
    });

    it('sends to /unauthorized whoever does not hold the role', () => {
      signIn(userWith([{ ...FIET, role: 'Teacher' }]));
      expect(redirectTo(run(anyEventRoleGuard('Participant')))).toBe('/unauthorized');
      expect(redirectTo(run(anyEventRoleGuard('Jury')))).toBe('/unauthorized');
    });

    it('does not take the super admin for a participant or a teacher', () => {
      signIn(userWith([], { isSuperAdmin: true }));
      expect(redirectTo(run(anyEventRoleGuard('Participant')))).toBe('/unauthorized');
      expect(redirectTo(run(anyEventRoleGuard('Teacher')))).toBe('/unauthorized');
    });

    it('sends to /unauthorized when there is no session', () => {
      expect(redirectTo(run(anyEventRoleGuard('Participant')))).toBe('/unauthorized');
    });
  });

  describe('routes of the signed-in area', () => {
    it('/works is for participants, like the "Mis trabajos" link', () => {
      const guard = declaredGuard('works');
      signIn(userWith([{ ...FIET, role: 'Teacher' }]));
      expect(redirectTo(run(guard))).toBe('/unauthorized');

      signIn(
        userWith([
          { ...FIET, role: 'Teacher' },
          { ...OTHER, role: 'Participant' },
        ]),
      );
      expect(run(guard)).toBe(true);
    });

    it('/reviews is for teachers, like the "Revisar trabajos" link', () => {
      const guard = declaredGuard('reviews');
      signIn(userWith([{ ...FIET, role: 'Participant' }]));
      expect(redirectTo(run(guard))).toBe('/unauthorized');

      signIn(
        userWith([
          { ...FIET, role: 'Participant' },
          { ...OTHER, role: 'Teacher' },
        ]),
      );
      expect(run(guard)).toBe(true);
    });
  });

  describe('global roles', () => {
    it('the coordinator guard lets in only the coordinator, not the super admin', () => {
      signIn(userWith([], { isCoordinator: true }));
      expect(run(coordinatorGuard)).toBe(true);

      signIn(userWith([], { isSuperAdmin: true }));
      expect(redirectTo(run(coordinatorGuard))).toBe('/unauthorized');

      signIn(userWith([{ ...FIET, role: 'Teacher' }]));
      expect(redirectTo(run(coordinatorGuard))).toBe('/unauthorized');
    });

    it('the super admin guard does not let the coordinator in', () => {
      signIn(userWith([], { isCoordinator: true }));
      expect(redirectTo(run(superAdminGuard))).toBe('/unauthorized');

      signIn(userWith([], { isSuperAdmin: true }));
      expect(run(superAdminGuard)).toBe(true);
    });

    it('a super admin that is also coordinator can do both', () => {
      signIn(userWith([], { isSuperAdmin: true, isCoordinator: true }));
      expect(run(superAdminGuard)).toBe(true);
      expect(run(coordinatorGuard)).toBe(true);
    });

    it('ignores the old per-event Coordinator rows: they no longer give any power', () => {
      signIn(userWith([{ ...FIET, role: 'Coordinator' }]));
      expect(redirectTo(run(coordinatorGuard))).toBe('/unauthorized');
      expect(redirectTo(runForEvent(attendanceStaffGuard, FIET.eventId))).toBe('/unauthorized');
    });
  });

  describe('attendance and evaluation questions', () => {
    it('are for the coordinator in any fair, and for a teacher in their own fair', () => {
      signIn(userWith([], { isCoordinator: true }));
      expect(runForEvent(attendanceStaffGuard, FIET.eventId)).toBe(true);
      expect(runForEvent(evaluationEditorGuard, OTHER.eventId)).toBe(true);

      signIn(userWith([{ ...FIET, role: 'Teacher' }]));
      expect(runForEvent(attendanceStaffGuard, FIET.eventId)).toBe(true);
      expect(runForEvent(evaluationEditorGuard, FIET.eventId)).toBe(true);
      expect(redirectTo(runForEvent(attendanceStaffGuard, OTHER.eventId))).toBe('/unauthorized');
    });

    it('are not for the super admin, a jury member or a participant', () => {
      signIn(userWith([], { isSuperAdmin: true }));
      expect(redirectTo(runForEvent(attendanceStaffGuard, FIET.eventId))).toBe('/unauthorized');

      signIn(
        userWith([
          { ...FIET, role: 'Jury' },
          { ...OTHER, role: 'Participant' },
        ]),
      );
      expect(redirectTo(runForEvent(attendanceStaffGuard, FIET.eventId))).toBe('/unauthorized');
      expect(redirectTo(runForEvent(evaluationEditorGuard, OTHER.eventId))).toBe('/unauthorized');
    });
  });

  describe('who each admin section is for', () => {
    it('fairs, their team and the report are for the coordinator', () => {
      signIn(userWith([], { isCoordinator: true }));
      for (const path of ['admin/events', 'admin/report']) {
        expect(run(declaredGuard(path)), path).toBe(true);
      }

      signIn(userWith([], { isSuperAdmin: true }));
      for (const path of ['admin/events', 'admin/report']) {
        expect(redirectTo(run(declaredGuard(path))), path).toBe('/unauthorized');
      }
    });

    it('users and institutions are for the super admin', () => {
      signIn(userWith([], { isSuperAdmin: true }));
      for (const path of ['admin/users', 'admin/institutions']) {
        expect(run(declaredGuard(path)), path).toBe(true);
      }

      signIn(userWith([], { isCoordinator: true }));
      for (const path of ['admin/users', 'admin/institutions']) {
        expect(redirectTo(run(declaredGuard(path))), path).toBe('/unauthorized');
      }
    });

    it('the team of a fair is a child of the fairs section', () => {
      const events = routes.flatMap((r) => r.children ?? []).find((r) => r.path === 'admin/events');
      expect(events?.children?.some((child) => child.path === ':eventId/team')).toBe(true);
    });
  });
});
