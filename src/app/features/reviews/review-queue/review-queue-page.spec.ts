import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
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

  async function open(works: AssignedWorkDto[]): Promise<void> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reviews', ReviewQueuePage);
    http.expectOne('/api/reviews/assigned').flush(works);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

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
});
