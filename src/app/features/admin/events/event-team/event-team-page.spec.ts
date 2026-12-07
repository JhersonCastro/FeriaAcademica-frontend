import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventSummary } from '../../../../core/events/events.service';
import { EventRoleMember, PagedResult, UserListItem } from '../../../../core/models/user';
import { EventTeamPage } from './event-team-page';

const EVENT: EventSummary = {
  id: 'e1',
  institutionId: 'i1',
  name: 'FIET 2026',
  status: 'Published',
  startDate: null,
  endDate: null,
  capacity: null,
  registered: 0,
  availableSeats: null,
  submissionDeadline: null,
};

function member(userId: string, fullName: string, role: EventRoleMember['role']): EventRoleMember {
  return { userId, fullName, email: `${userId}@test.edu.co`, role };
}

const DIANA = member('u-diana', 'Diana Cerón', 'Teacher');
const JULIAN = member('u-julian', 'Julián Jurado', 'Jury');
const LAURA = member('u-laura', 'Laura Muñoz', 'Participant');

function candidate(id: string, fullName: string): UserListItem {
  return {
    id,
    email: `${id}@test.edu.co`,
    fullName,
    isSuperAdmin: false,
    isCoordinator: false,
    status: 'Active',
    roles: [],
  };
}

function page(items: UserListItem[]): PagedResult<UserListItem> {
  return { items, page: 1, pageSize: 8, total: items.length };
}

describe('EventTeamPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'admin/events/:eventId/team', component: EventTeamPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  async function open(members: EventRoleMember[]): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/team', EventTeamPage);
    http.expectOne('/api/events').flush([EVENT]);
    http.expectOne('/api/events/e1/roles').flush(members);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  function button(label: string): HTMLButtonElement | undefined {
    return [...root.querySelectorAll('button')].find((item) =>
      item.textContent?.trim().startsWith(label),
    );
  }

  function click(label: string): void {
    const target = button(label);
    expect(target, `button "${label}"`).toBeDefined();
    target!.click();
    harness.detectChanges();
  }

  function names(): string[] {
    return [...root.querySelectorAll('tbody tr td:first-child')].map(
      (cell) => cell.textContent?.trim() ?? '',
    );
  }

  it('lists only teachers and jury members, with the count of each filter', async () => {
    await open([JULIAN, LAURA, DIANA]);

    expect(names()).toEqual(['Diana Cerón', 'Julián Jurado']);
    expect(button('Todos')!.textContent).toContain('2');
    expect(button('Profesores')!.textContent).toContain('1');
    expect(button('Jurados')!.textContent).toContain('1');
  });

  it('filters by role', async () => {
    await open([DIANA, JULIAN]);

    click('Jurados');
    expect(names()).toEqual(['Julián Jurado']);
    click('Profesores');
    expect(names()).toEqual(['Diana Cerón']);
    click('Todos');
    expect(names()).toEqual(['Diana Cerón', 'Julián Jurado']);
  });

  it('tells when the fair has no team yet', async () => {
    await open([LAURA]);

    expect(root.textContent).toContain('Esta feria todavía no tiene profesores ni jurados.');
  });

  it('shows the backend error when loading the team fails', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/team', EventTeamPage);
    http.expectOne('/api/events').flush([EVENT]);
    http.expectOne('/api/events/e1/roles').flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();

    expect((harness.routeNativeElement as HTMLElement).textContent).toContain(
      'No tienes permisos para realizar esta acción.',
    );
  });

  describe('taking somebody out', () => {
    it('asks first and then removes the role and reloads the team', async () => {
      await open([DIANA, JULIAN]);

      click('Quitar');
      expect(root.querySelector('dialog')?.textContent).toContain('Quitar a Diana Cerón');

      click('Quitar profesor');
      http.expectOne('/api/events/e1/roles/u-diana/Teacher').flush(null, {
        status: 204,
        statusText: 'No Content',
      });
      http.expectOne('/api/events/e1/roles').flush([JULIAN]);
      harness.detectChanges();

      expect(names()).toEqual(['Julián Jurado']);
      expect(root.textContent).toContain('Diana Cerón ya no es profesor de la feria.');
    });

    it('cancelling removes nothing', async () => {
      await open([DIANA]);

      click('Quitar');
      click('Cancelar');

      http.expectNone('/api/events/e1/roles/u-diana/Teacher');
      expect(names()).toEqual(['Diana Cerón']);
    });

    it('explains why a jury member who already scored cannot be removed', async () => {
      await open([JULIAN]);

      click('Quitar');
      click('Quitar jurado');
      http.expectOne('/api/events/e1/roles/u-julian/Jury').flush(
        {
          title: 'Business rule violation',
          status: 400,
          detail: 'This jury member has already scored works and cannot be removed.',
        },
        { status: 400, statusText: 'Bad Request' },
      );
      harness.detectChanges();

      expect(root.querySelector('dialog')?.textContent).toContain(
        'Este jurado ya calificó trabajos y no se puede quitar.',
      );
      expect(names()).toEqual(['Julián Jurado']);
    });

    it('explains why a teacher with students cannot be removed', async () => {
      await open([DIANA]);

      click('Quitar');
      click('Quitar profesor');
      http.expectOne('/api/events/e1/roles/u-diana/Teacher').flush(
        {
          title: 'Business rule violation',
          status: 400,
          detail: 'This teacher has students or works to review and cannot be removed.',
        },
        { status: 400, statusText: 'Bad Request' },
      );
      harness.detectChanges();

      expect(root.querySelector('dialog')?.textContent).toContain(
        'Este profesor tiene estudiantes o trabajos por revisar y no se puede quitar.',
      );
    });
  });

  describe('giving a role', () => {
    // The search waits a moment after the last key. The timers are faked before the page opens,
    // so the wait that starts with the page itself is a fake one too.
    beforeEach(() => vi.useFakeTimers());

    function search(term: string, found: UserListItem[]): void {
      const input = root.querySelector<HTMLInputElement>('#team-search')!;
      input.value = term;
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
      vi.advanceTimersByTime(300);
      http
        .expectOne(
          (request) => request.url === '/api/users' && request.params.get('search') === term,
        )
        .flush(page(found));
      harness.detectChanges();
    }

    function chooseResult(name: string): void {
      const result = [...root.querySelectorAll<HTMLButtonElement>('.result')].find((item) =>
        item.textContent?.includes(name),
      );
      expect(result, `result "${name}"`).toBeDefined();
      result!.click();
      harness.detectChanges();
    }

    it('searches active people, picks one and gives them the role', async () => {
      await open([DIANA]);

      search('jur', [
        candidate('u-julia', 'Julia Jurado'),
        candidate('u-juliana', 'Juliana Jurado'),
      ]);
      expect(root.querySelectorAll('.result')).toHaveLength(2);
      expect(button('Asignar a la feria')!.disabled).toBe(true);

      chooseResult('Julia Jurado');
      expect(button('Asignar a la feria')!.disabled).toBe(false);

      click('Asignar a la feria');
      const post = http.expectOne('/api/events/e1/roles');
      expect(post.request.method).toBe('POST');
      expect(post.request.body).toEqual({ userId: 'u-julia', role: 'Jury' });
      post.flush(null, { status: 204, statusText: 'No Content' });
      http
        .expectOne((r) => r.method === 'GET' && r.url === '/api/events/e1/roles')
        .flush([DIANA, member('u-julia', 'Julia Jurado', 'Jury')]);
      harness.detectChanges();

      expect(names()).toEqual(['Diana Cerón', 'Julia Jurado']);
      expect(root.textContent).toContain('Julia Jurado quedó como jurado de la feria.');
    });

    it('asks only for active users', async () => {
      await open([]);

      const input = root.querySelector<HTMLInputElement>('#team-search')!;
      input.value = 'ana';
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
      vi.advanceTimersByTime(300);
      const request = http.expectOne((r) => r.url === '/api/users');
      expect(request.request.params.get('status')).toBe('Active');
      request.flush(page([]));
    });

    it('does not search with fewer than two letters', async () => {
      await open([]);

      const input = root.querySelector<HTMLInputElement>('#team-search')!;
      input.value = 'a';
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
      vi.advanceTimersByTime(300);
      http.expectNone((r) => r.url === '/api/users');
    });

    it('does not offer people who already have the chosen role in the fair', async () => {
      await open([JULIAN]);

      search('jul', [candidate('u-julian', 'Julián Jurado'), candidate('u-julia', 'Julia Mena')]);

      expect([...root.querySelectorAll('.result')].map((item) => item.textContent)).toEqual([
        expect.stringContaining('Julia Mena'),
      ]);
    });

    it('shows the backend error when the role cannot be given', async () => {
      await open([]);

      search('jul', [candidate('u-julia', 'Julia Jurado')]);
      chooseResult('Julia Jurado');
      click('Asignar a la feria');
      http.expectOne('/api/events/e1/roles').flush(
        {
          title: 'Business rule violation',
          status: 400,
          detail: 'The user already has the Jury role in this event.',
        },
        { status: 400, statusText: 'Bad Request' },
      );
      harness.detectChanges();

      expect(root.textContent).toContain('El usuario ya tiene ese rol en esta feria.');
    });
  });
});
