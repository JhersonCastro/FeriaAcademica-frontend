import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventStageDto } from '../../../core/events/events.service';
import { AssignedWorkDto } from '../../../core/models/work';
import { ReviewQueuePage } from './review-queue-page';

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
    canSendBack: true,
    queuePosition: 1,
    artifacts: [],
    ...overrides,
  };
}

describe('ReviewQueuePage', () => {
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'reviews', component: ReviewQueuePage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** The Admission stage of a fair, ending `daysFromNow` days from now (negative: already over). */
  function admission(daysFromNow: number): EventStageDto {
    const end = new Date(Date.now() + daysFromNow * 24 * 3_600_000);
    return {
      type: 'Admission',
      status: 'Open',
      startDate: new Date(end.getTime() - 30 * 24 * 3_600_000).toISOString(),
      endDate: end.toISOString(),
    };
  }

  /** Opens the queue; each fair answers with its stages (none by default). */
  async function open(
    works: AssignedWorkDto[],
    stagesByEvent: Record<string, EventStageDto[]> = {},
  ): Promise<void> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reviews', ReviewQueuePage);
    http.expectOne('/api/reviews/assigned').flush(works);
    for (const eventId of new Set(works.map((work) => work.eventId))) {
      http.expectOne(`/api/events/${eventId}/stages`).flush(stagesByEvent[eventId] ?? []);
    }
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const actions = () => [...root.querySelectorAll('tbody tr td:last-child')];

  const numbers = () =>
    [...root.querySelectorAll('tbody tr td:first-child')].map((cell) => cell.textContent?.trim());

  it('numbers the works that wait, in the order the backend gives them', async () => {
    await open([
      work({ id: 'a', title: 'Primero', queuePosition: 1 }),
      work({ id: 'b', title: 'Segundo', queuePosition: 2 }),
      work({ id: 'c', title: 'Tercero', queuePosition: 3 }),
    ]);

    expect(root.querySelector('th')?.textContent?.trim()).toBe('N.º');
    expect(numbers()).toEqual(['1', '2', '3']);
  });

  it('shows a dash for the work already in review', async () => {
    await open([
      work({ id: 'a', status: 'InReview', queuePosition: null, title: 'En curso' }),
      work({ id: 'b', title: 'Siguiente', queuePosition: 1 }),
    ]);

    expect(numbers()).toEqual(['—', '1']);
    expect(root.textContent).toContain('Continuar revisión');
  });

  it('explains the order of the queue', async () => {
    await open([work()]);

    expect(root.textContent).toContain('Se revisa por orden de llegada');
    expect(root.textContent).toContain('vuelve al final de la cola');
  });

  it('shows no number and no note when nothing waits', async () => {
    await open([]);

    expect(root.textContent).toContain('No tienes trabajos pendientes de revisión.');
    expect(root.textContent).not.toContain('Se revisa por orden de llegada');
  });

  describe('the Admission stage', () => {
    it('says until when each work can be reviewed', async () => {
      await open([work({ id: 'a' })], { e1: [admission(10)] });

      expect(text()).toContain('Se puede revisar hasta el');
      expect(actions()[0].querySelector('a')).not.toBeNull();
      expect(root.querySelector('.alert--warning')).toBeNull();
    });

    it('turns off the review of the works of a fair whose Admission stage ended, and explains it', async () => {
      await open([work({ id: 'a', eventName: 'FIET 2026' })], { e1: [admission(-2)] });

      expect(text()).toContain('La etapa de admisión de FIET 2026 terminó');
      expect(text()).toContain('El coordinador puede ampliar la etapa.');
      expect(actions()[0].querySelector('a')).toBeNull();
      const disabled = actions()[0].querySelector('button')!;
      expect(disabled.disabled).toBe(true);
      expect(text()).not.toContain('Se puede revisar hasta el');
    });

    it('also turns off "Continuar revisión" for a work already in review', async () => {
      await open([work({ id: 'a', status: 'InReview', queuePosition: null })], {
        e1: [admission(-1)],
      });

      expect(actions()[0].querySelector('button')?.textContent?.trim()).toBe('Continuar revisión');
      expect(actions()[0].querySelector('button')?.disabled).toBe(true);
    });

    it('treats each fair on its own', async () => {
      await open(
        [
          work({ id: 'a', eventId: 'e1', eventName: 'FIET 2026' }),
          work({ id: 'b', eventId: 'e2', eventName: 'Feria Empresarial', title: 'Otro' }),
        ],
        { e1: [admission(-2)], e2: [admission(5)] },
      );

      const [first, second] = actions();
      expect(first.querySelector('button')?.disabled).toBe(true);
      expect(second.querySelector('a')).not.toBeNull();
      expect(root.querySelectorAll('.alert--warning')).toHaveLength(1);
    });

    it('says nothing about it when the fair has no Admission stage with an end date', async () => {
      await open([work({ id: 'a' })], {
        e1: [{ type: 'Admission', status: 'Scheduled', startDate: null, endDate: null }],
      });

      expect(text()).not.toContain('Se puede revisar hasta el');
      expect(actions()[0].querySelector('a')).not.toBeNull();
    });

    it('keeps the queue working when the stages cannot be read', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/reviews', ReviewQueuePage);
      http.expectOne('/api/reviews/assigned').flush([work({ id: 'a' })]);
      http.expectOne('/api/events/e1/stages').flush({}, { status: 500, statusText: 'Error' });
      harness.detectChanges();
      root = harness.routeNativeElement as HTMLElement;

      expect(actions()[0].querySelector('a')).not.toBeNull();
      expect(root.querySelector('.alert--warning')).toBeNull();
    });
  });
});
