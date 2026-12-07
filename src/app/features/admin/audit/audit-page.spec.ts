import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuditLogDto } from '../../../core/models/audit';
import { PagedResult, UserListItem } from '../../../core/models/user';
import { AuditPage } from './audit-page';

function entry(overrides: Partial<AuditLogDto> = {}): AuditLogDto {
  return {
    id: 'a1',
    at: '2026-12-07T15:16:00Z',
    userId: 'u1',
    userName: 'Jorge Valencia',
    method: 'POST',
    route: 'api/auth/login',
    resource: 'Auth',
    resourceId: null,
    statusCode: 200,
    ...overrides,
  };
}

function page(items: AuditLogDto[], overrides: Partial<PagedResult<AuditLogDto>> = {}) {
  return { items, page: 1, pageSize: 20, total: items.length, ...overrides };
}

function person(id: string, fullName: string): UserListItem {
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

const ROWS: AuditLogDto[] = [
  entry(),
  entry({ id: 'a2', at: '2026-12-07T15:12:00Z', userId: null, userName: null, statusCode: 401 }),
  entry({
    id: 'a3',
    at: '2026-12-07T14:58:00Z',
    userName: 'Carolina Coordinadora',
    method: 'PUT',
    route: 'api/events/{id:guid}/stages',
    resource: 'Events',
    resourceId: 'af2cf688-f764-492b-aedc-92dbb11ccfc5',
    statusCode: 204,
  }),
  entry({
    id: 'a4',
    userName: 'Carolina Coordinadora',
    method: 'DELETE',
    route: 'api/events/{id:guid}/roles/{userId:guid}/{role}',
    resource: 'Events',
    statusCode: 400,
  }),
];

describe('AuditPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'admin/audit', component: AuditPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** The log request, whatever its filters; the people filter is answered apart. */
  const logRequests = () =>
    http.match((request) => request.url === '/api/audit-logs' && request.method === 'GET');

  async function open(
    log: PagedResult<AuditLogDto> = page(ROWS, { total: 366 }),
    people: UserListItem[] = [
      person('u1', 'Jorge Valencia'),
      person('u2', 'Carolina Coordinadora'),
    ],
  ): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/audit', AuditPage);
    const [request] = logRequests();
    request.flush(log);
    http
      .expectOne((r) => r.url === '/api/users')
      .flush({ items: people, page: 1, pageSize: 100, total: people.length });
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const rows = () => [...root.querySelectorAll<HTMLElement>('tbody tr')];
  const cells = (row: HTMLElement) =>
    [...row.querySelectorAll('td')].map((cell) =>
      (cell.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim().startsWith(label));

  function choose(id: string, value: string): void {
    const select = root.querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    harness.detectChanges();
  }

  function type(id: string, value: string): void {
    const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  it('asks for the first page, 20 rows, newest first, without filters', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/audit', AuditPage);

    const [request] = logRequests();
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('pageSize')).toBe('20');
    for (const key of ['userId', 'resource', 'method', 'from', 'to']) {
      expect(request.request.params.has(key), key).toBe(false);
    }
    request.flush(page([]));
    http
      .expectOne((r) => r.url === '/api/users')
      .flush({ items: [], page: 1, pageSize: 100, total: 0 });
  });

  it('explains what the screen is', async () => {
    await open();

    expect(text()).toContain('Registro de acciones · Solo lectura · Hora de Colombia');
    expect(text()).toContain('Registro de solo lectura');
    expect(text()).toContain('No se guardan cuerpos, correos ni contraseñas.');
    expect(text()).toContain('Acciones registradas · 366');
  });

  it('prints each action with the date in Colombia time, who did it and how it ended', async () => {
    await open();

    // 15:16 UTC is 10:16 in Colombia (UTC−5).
    expect(cells(rows()[0])).toEqual([
      '7 dic 2026, 10:16',
      'Jorge Valencia',
      'POST',
      'api/auth/login',
      'Auth',
      '200',
    ]);
  });

  it('calls a request without session anonymous and marks the rejected ones', async () => {
    await open();

    const anonymous = cells(rows()[1]);
    expect(anonymous[1]).toBe('Anónimo (sin sesión)');
    expect(anonymous[5]).toBe('401 · Rechazado');
    expect(rows()[1].querySelector('.chip--danger')).not.toBeNull();
    expect(rows()[0].querySelector('.chip--success')).not.toBeNull();
  });

  it('colours the method and writes the route without the type of its values', async () => {
    await open();

    const chip = (index: number) => rows()[index].querySelector('td:nth-child(3) .chip')!.className;
    expect(chip(0)).toContain('chip--info');
    expect(chip(2)).toContain('chip--warning');
    expect(chip(3)).toContain('chip--danger');
    expect(cells(rows()[3])[3]).toBe('api/events/{id}/roles/{userId}/{role}');
  });

  it('shows the shortened id the request acted on, with the whole one on hover', async () => {
    await open();

    const secondary = rows()[2].querySelector('.table__secondary')!;
    expect(secondary.textContent?.trim()).toBe('id af2cf688…');
    expect(secondary.getAttribute('title')).toBe('af2cf688-f764-492b-aedc-92dbb11ccfc5');
    expect(rows()[0].querySelector('.table__secondary')).toBeNull();
  });

  it('offers every account, every controller and the four methods as filters', async () => {
    await open();

    const options = (id: string) =>
      [...root.querySelectorAll<HTMLOptionElement>(`#${id} option`)].map((o) =>
        o.textContent?.trim(),
      );
    expect(options('audit-user')).toEqual(['Todos', 'Carolina Coordinadora', 'Jorge Valencia']);
    expect(options('audit-resource')).toHaveLength(12);
    expect(options('audit-resource')).toContain('Events');
    expect(options('audit-method')).toEqual(['Todos', 'POST', 'PUT', 'PATCH', 'DELETE']);
  });

  it('does not ask again until "Filtrar" is pressed, and then sends the filters', async () => {
    await open();

    choose('audit-user', 'u2');
    choose('audit-resource', 'Events');
    choose('audit-method', 'PUT');
    expect(logRequests()).toHaveLength(0);

    button('Filtrar')!.click();
    harness.detectChanges();
    const [request] = logRequests();
    expect(request.request.params.get('userId')).toBe('u2');
    expect(request.request.params.get('resource')).toBe('Events');
    expect(request.request.params.get('method')).toBe('PUT');
    expect(request.request.params.get('page')).toBe('1');
    request.flush(page([ROWS[2]]));
    harness.detectChanges();

    expect(rows()).toHaveLength(1);
    expect(text()).toContain('Acciones registradas · 1');
  });

  it('sends the dates as the first and last instant of Colombia days in UTC', async () => {
    await open();

    type('audit-from', '2026-12-07');
    type('audit-to', '2026-12-07');
    button('Filtrar')!.click();
    harness.detectChanges();

    const [request] = logRequests();
    expect(request.request.params.get('from')).toBe('2026-12-07T05:00:00.000Z');
    expect(request.request.params.get('to')).toBe('2026-12-08T04:59:59.999Z');
    request.flush(page([]));
  });

  it('does not send a range that ends before it starts', async () => {
    await open();

    type('audit-from', '2026-12-08');
    type('audit-to', '2026-12-07');
    button('Filtrar')!.click();
    harness.detectChanges();

    expect(logRequests()).toHaveLength(0);
    expect(root.querySelector('[role=alert]')?.textContent).toContain(
      '«Desde» no puede ser posterior',
    );
  });

  it('clears the filters and asks for everything again', async () => {
    await open();
    choose('audit-method', 'DELETE');
    button('Filtrar')!.click();
    logRequests()[0].flush(page([ROWS[3]]));
    harness.detectChanges();

    button('Limpiar')!.click();
    harness.detectChanges();

    const [request] = logRequests();
    expect(request.request.params.has('method')).toBe(false);
    expect(root.querySelector<HTMLSelectElement>('#audit-method')!.value).toBe('');
    request.flush(page(ROWS));
  });

  it('says there is nothing with those filters, or nothing at all', async () => {
    await open(page([]));
    expect(text()).toContain('Todavía no hay acciones registradas.');

    choose('audit-resource', 'Jury');
    button('Filtrar')!.click();
    logRequests()[0].flush(page([]));
    harness.detectChanges();
    expect(text()).toContain('No hay acciones registradas con esos filtros.');
  });

  describe('pagination', () => {
    const many = () => page(ROWS, { total: 366 });

    it('says where the person is and offers the pages as in the design', async () => {
      await open(many());

      expect(text()).toContain('366 registros · Página 1 de 19 · 20 por página');
      const labels = [...root.querySelectorAll('.pager__controls > *')].map((el) =>
        el.textContent?.trim(),
      );
      expect(labels).toEqual(['‹', '1', '2', '3', '…', '19', '›']);
      expect(root.querySelector('.pager [aria-current=page]')?.textContent?.trim()).toBe('1');
      expect((button('‹') as HTMLButtonElement).disabled).toBe(true);
    });

    it('goes to the next page keeping the filters', async () => {
      await open(many());
      choose('audit-resource', 'Auth');
      button('Filtrar')!.click();
      logRequests()[0].flush(many());
      harness.detectChanges();

      (button('›') as HTMLButtonElement).click();
      harness.detectChanges();

      const [request] = logRequests();
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('resource')).toBe('Auth');
      request.flush(page(ROWS, { page: 2, total: 366 }));
      harness.detectChanges();
      expect(text()).toContain('Página 2 de 19');
    });

    it('goes to the last page from its button', async () => {
      await open(many());

      button('19')!.click();
      harness.detectChanges();

      const [request] = logRequests();
      expect(request.request.params.get('page')).toBe('19');
      request.flush(page(ROWS, { page: 19, total: 366 }));
      harness.detectChanges();
      expect((button('›') as HTMLButtonElement).disabled).toBe(true);
    });

    it('goes back to the first page when the filters change', async () => {
      await open(many());
      button('2')!.click();
      logRequests()[0].flush(page(ROWS, { page: 2, total: 366 }));
      harness.detectChanges();

      choose('audit-method', 'POST');
      button('Filtrar')!.click();

      expect(logRequests()[0].request.params.get('page')).toBe('1');
    });
  });

  it('shows the backend error when the log cannot be loaded', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/audit', AuditPage);
    logRequests()[0].flush({}, { status: 403, statusText: 'Forbidden' });
    http
      .expectOne((r) => r.url === '/api/users')
      .flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;

    expect(text()).toContain('No pudimos cargar el registro');
    expect(text()).toContain('No tienes permisos para realizar esta acción.');
  });

  it('keeps working without the list of accounts', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/audit', AuditPage);
    logRequests()[0].flush(page(ROWS, { total: 4 }));
    http.expectOne((r) => r.url === '/api/users').flush({}, { status: 500, statusText: 'Error' });
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;

    expect(rows()).toHaveLength(4);
    expect([...root.querySelectorAll('#audit-user option')]).toHaveLength(1);
  });
});
