import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventStageDto } from '../../../core/events/events.service';
import { AssignedWorkDto } from '../../../core/models/work';
import { ReviewWorkPage } from './review-work-page';

function work(overrides: Partial<AssignedWorkDto> = {}): AssignedWorkDto {
  return {
    id: 'w1',
    eventId: 'e1',
    eventName: 'FIET 2026',
    title: 'Sistema de riego',
    summary: null,
    status: 'Submitted',
    currentAttempt: 1,
    rejectionCount: 0,
    maxRejections: 3,
    enqueuedAt: '2026-10-28T14:41:00Z',
    eventStatus: 'Published',
    canSendBack: true,
    artifacts: [],
    ...overrides,
  };
}

/** The Admission stage of the fair, ending `daysFromNow` days from now (negative: already over). */
function admission(daysFromNow: number): EventStageDto {
  const end = new Date(Date.now() + daysFromNow * 24 * 3_600_000);
  return {
    type: 'Admission',
    status: 'Open',
    startDate: new Date(end.getTime() - 30 * 24 * 3_600_000).toISOString(),
    endDate: end.toISOString(),
  };
}

describe('ReviewWorkPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'reviews/:workId', component: ReviewWorkPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Opens the work that is in the assigned list; the fair answers with its stages. */
  async function open(assigned: AssignedWorkDto, stages: EventStageDto[] = []): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reviews/w1', ReviewWorkPage);
    http.expectOne('/api/reviews/assigned').flush([assigned]);
    http.expectOne('/api/events/e1/stages').flush(stages);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);

  it('says until when the work can be reviewed and offers to open the review', async () => {
    await open(work(), [admission(5)]);

    expect(text()).toContain('Puedes abrir y decidir esta revisión hasta el');
    expect(text()).toContain('cuando termina la etapa de admisión');
    expect(button('Abrir revisión')).toBeDefined();
    expect(text()).not.toContain('La etapa de admisión terminó');
  });

  it('offers neither to open nor to decide once the Admission stage ended, and explains it', async () => {
    await open(work(), [admission(-1)]);

    expect(text()).toContain('La etapa de admisión terminó');
    expect(text()).toContain('El coordinador puede ampliar la etapa.');
    expect(button('Abrir revisión')).toBeUndefined();
    expect(
      root.querySelector('[aria-labelledby="review-decision-title"] a[href="/reviews"]')
        ?.textContent,
    ).toContain('Volver a la bandeja');
    expect(text()).not.toContain('Puedes abrir y decidir esta revisión hasta el');
  });

  it('does not let a review already in progress be decided after the stage ended', async () => {
    await open(work({ status: 'InReview' }), [admission(-1)]);

    expect(text()).toContain('La etapa de admisión terminó');
    expect(root.querySelector('form')).toBeNull();
    expect(button('Guardar decisión')).toBeUndefined();
  });

  it('shows the decision form for a review in progress while the stage is open', async () => {
    await open(work({ status: 'InReview' }), [admission(5)]);

    expect(root.querySelector('form')).not.toBeNull();
    expect(text()).toContain('Puedes abrir y decidir esta revisión hasta el');
  });

  it('says nothing about the stage when the fair has no end date for it', async () => {
    await open(work(), []);

    expect(text()).not.toContain('Puedes abrir y decidir esta revisión hasta el');
    expect(text()).not.toContain('La etapa de admisión terminó');
    expect(button('Abrir revisión')).toBeDefined();
  });

  it('keeps working when the stages cannot be read: the backend has the last word', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reviews/w1', ReviewWorkPage);
    http.expectOne('/api/reviews/assigned').flush([work()]);
    http.expectOne('/api/events/e1/stages').flush({}, { status: 500, statusText: 'Error' });
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;

    expect(button('Abrir revisión')).toBeDefined();
    expect(text()).not.toContain('La etapa de admisión terminó');
  });

  it('does not look for the stages of an approved work, which can only be consulted', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reviews/w1', ReviewWorkPage);
    http.expectOne('/api/reviews/assigned').flush([]);
    http.expectOne('/api/reviews/approved').flush([work({ status: 'Admitted' })]);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;

    http.expectNone('/api/events/e1/stages');
    expect(text()).toContain('Estado de la entrega');
  });

  it('shows the backend message when it refuses to open the review for the Admission stage', async () => {
    await open(work(), []);

    button('Abrir revisión')!.click();
    http.expectOne('/api/reviews/w1/start').flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'The admission stage is over.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(root.querySelector('[role=alert]')?.textContent).toContain(
      'La etapa de admisión terminó: ya no se pueden abrir ni decidir revisiones.',
    );
  });
});
