import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PendingEvaluationDto } from '../../../core/models/evaluation';
import { EvaluateListPage } from './evaluate-list-page';

function fair(overrides: Partial<PendingEvaluationDto> = {}): PendingEvaluationDto {
  return {
    eventId: 'e1',
    eventName: 'FIET 2026',
    questionsCount: 3,
    evaluationEndsAt: '2026-12-21T13:00:00Z',
    works: [
      { workId: 'w1', title: 'Chatbot de bienestar', summary: 'Asistente.', answered: true },
      { workId: 'w2', title: 'Plataforma del aire', summary: null, answered: false },
    ],
    ...overrides,
  };
}

describe('EvaluateListPage', () => {
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'evaluate', component: EvaluateListPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(fairs: PendingEvaluationDto[]): Promise<void> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/evaluate', EvaluateListPage);
    http.expectOne('/api/evaluations/pending').flush(fairs);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');

  it('lists the works of a fair with how many the person already evaluated', async () => {
    await open([fair()]);

    expect(text()).toContain('FIET 2026');
    expect(text()).toContain('Evaluaste 1 de 2 trabajos');
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Cambiar respuestas');
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe('/evaluate/e1/w2');
  });

  it('keeps a fair that has no works yet and says why there is nothing to evaluate', async () => {
    await open([fair({ works: [] })]);

    expect(text()).toContain('FIET 2026');
    expect(text()).toContain(
      'Todavía no hay trabajos de otras personas para evaluar en esta feria.',
    );
    expect(root.querySelector('table')).toBeNull();
    expect(root.querySelector('.gauge')).toBeNull();
  });

  it('shows the fair without works next to the ones that have them', async () => {
    await open([fair(), fair({ eventId: 'e2', eventName: 'Feria Empresarial', works: [] })]);

    expect(root.querySelectorAll('section.card')).toHaveLength(2);
    expect(root.querySelectorAll('table')).toHaveLength(1);
    expect(text()).toContain('Feria Empresarial');
  });

  it('explains the three conditions when no fair qualifies', async () => {
    await open([]);

    expect(text()).toContain('No tienes trabajos por evaluar.');
    const conditions = [...root.querySelectorAll('.conditions li')].map((item) =>
      item.textContent?.trim(),
    );
    expect(conditions).toHaveLength(3);
    expect(conditions[0]).toContain('Asististe');
    expect(conditions[1]).toContain('etapa de evaluación está abierta');
    expect(conditions[2]).toContain('preguntas de evaluación');
  });

  it('shows the backend error', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/evaluate', EvaluateListPage);
    http.expectOne('/api/evaluations/pending').flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();

    expect((harness.routeNativeElement as HTMLElement).textContent).toContain(
      'No tienes permisos para realizar esta acción.',
    );
  });
});
