import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { EventSummary } from '../../../core/events/events.service';
import { UserDto } from '../../../core/models/user';
import { CreateWorkPage } from './create-work-page';

@Component({ template: '' })
class WorkStub {}

const FUTURE = new Date(Date.now() + 7 * 24 * 3_600_000).toISOString();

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
  submissionOpensAt: null,
  submissionDeadline: FUTURE,
};

const USER: UserDto = {
  id: 'u-laura',
  email: 'laura@test.edu.co',
  fullName: 'Laura Gómez',
  phoneNumber: null,
  birthDate: null,
  guardianName: null,
  guardianEmail: null,
  isSuperAdmin: false,
  isCoordinator: false,
  status: 'Active',
  createdAt: '2026-10-01T00:00:00Z',
  eventRoles: [{ eventId: 'e1', eventName: 'FIET 2026', role: 'Participant' }],
};

describe('CreateWorkPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'works/new', component: CreateWorkPage },
          { path: 'works/:workId', component: WorkStub },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService)
      .login({ email: USER.email, password: 'UnaClaveSegura1!', remember: false })
      .subscribe();
    http.expectOne('/api/auth/login').flush(USER);
  });

  afterEach(() => http.verify());

  async function open(invitedBy: string | null = 'p1'): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/works/new', CreateWorkPage);
    http.expectOne('/api/events').flush([EVENT]);
    http
      .expectOne('/api/events/e1/participations/me')
      .flush({ id: 'part1', eventId: 'e1', invitedBy });
    http.expectOne('/api/events/e1/professors').flush([{ id: 'p1', fullName: 'Diana Cerón' }]);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  function type(id: string, value: string): void {
    const field = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  const submit = () => root.querySelector<HTMLButtonElement>('button[type=submit]')!;

  it('shows the professor who invited the person as the reviewer', async () => {
    await open();

    expect(root.querySelector('#work-reviewer')?.textContent).toContain('Diana Cerón');
    expect(submit().disabled).toBe(false);
  });

  it('creates the work without sending a professor: the backend takes it from the invitation', async () => {
    await open();
    type('work-title', '  Sistema de riego  ');
    type('work-summary', 'Riego con LoRaWAN.');

    submit().click();
    harness.detectChanges();

    const request = http.expectOne('/api/works');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      participationId: 'part1',
      title: 'Sistema de riego',
      summary: 'Riego con LoRaWAN.',
    });
    expect('professorId' in request.request.body).toBe(false);
    request.flush({ id: 'w1' }, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/works/w1');
  });

  it('sends a work without summary as null', async () => {
    await open();
    type('work-title', 'Solo título');

    submit().click();

    const request = http.expectOne('/api/works');
    expect(request.request.body.summary).toBeNull();
    request.flush({ id: 'w2' }, { status: 201, statusText: 'Created' });
  });

  it('does not let the person create it when no professor invited them: nobody could review it', async () => {
    await open(null);

    expect(root.textContent).toContain('Sin profesor asignado');
    expect(submit().disabled).toBe(true);
    type('work-title', 'Algo');
    submit().click();
    http.expectNone('/api/works');
  });

  it('asks for the title before sending anything', async () => {
    await open();

    submit().click();
    harness.detectChanges();

    http.expectNone('/api/works');
  });

  it('shows the backend message when it refuses the work', async () => {
    await open();
    type('work-title', 'Sistema de riego');

    submit().click();
    http.expectOne('/api/works').flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'This participation has no professor to review its works.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(root.querySelector('[role=alert]')).not.toBeNull();
  });
});
