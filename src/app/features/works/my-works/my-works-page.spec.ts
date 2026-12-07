import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MyWorkDto } from '../../../core/models/work';
import { MyWorksPage } from './my-works-page';

function work(overrides: Partial<MyWorkDto> = {}): MyWorkDto {
  return {
    id: 'w1',
    eventId: 'e1',
    eventName: 'FIET 2026',
    title: 'Sistema de riego',
    status: 'Draft',
    currentAttempt: 1,
    rejectionCount: 0,
    maxRejections: 3,
    submittedAt: null,
    submissionDeadline: null,
    lastReviewResult: null,
    lastReviewObservations: null,
    queuePosition: null,
    ...overrides,
  };
}

describe('MyWorksPage', () => {
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'works', component: MyWorksPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(works: MyWorkDto[]): Promise<void> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/works', MyWorksPage);
    http.expectOne('/api/works/mine').flush(works);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  /** What the "Posición en la cola" cell of each row says. */
  const positions = () =>
    [...root.querySelectorAll('tbody tr')].map((row) =>
      row
        .querySelector('td[data-label="Posición en la cola"]')!
        .textContent!.replace(/\s+/g, ' ')
        .trim(),
    );

  it('shows the place of a submitted work in the queue', async () => {
    await open([work({ status: 'Submitted', queuePosition: 3 })]);

    expect(root.querySelector('th:nth-child(3)')?.textContent).toContain('Posición en la cola');
    expect(positions()).toEqual(['N.º 3 en la cola']);
  });

  it('says the professor is reviewing a work in review, and leaves the others with a dash', async () => {
    await open([
      work({ id: 'a', status: 'Draft' }),
      work({ id: 'b', status: 'InReview', queuePosition: 2 }),
      work({ id: 'c', status: 'Admitted' }),
    ]);

    expect(positions()).toEqual(['—', 'Lo revisa tu profesor', '—']);
  });

  it('does not invent a position when the backend sends none', async () => {
    await open([work({ status: 'Submitted', queuePosition: undefined })]);

    expect(positions()).toEqual(['—']);
  });

  it('explains the order of the queue only while a work is waiting', async () => {
    await open([work({ status: 'Submitted', queuePosition: 1 })]);
    expect(root.textContent).toContain('Tu profesor revisa por orden de envío');
  });

  it('leaves the note out when nothing is waiting', async () => {
    await open([work({ status: 'Draft' }), work({ id: 'w2', status: 'Admitted' })]);

    expect(root.textContent).not.toContain('Tu profesor revisa por orden de envío');
  });
});
