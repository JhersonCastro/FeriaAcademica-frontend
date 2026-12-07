import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventDashboardDto, QuestionResult, RankedWork } from '../../../core/models/dashboard';
import { EventDashboardPage } from './event-dashboard-page';

const URL = '/api/events/e1/dashboard';

function work(overrides: Partial<RankedWork> = {}): RankedWork {
  return {
    workId: 'w1',
    title: 'Plataforma de monitoreo del aire',
    authorName: 'Laura Gómez',
    position: 1,
    juryScore: 9,
    attendeeScore: 9.12,
    finalScore: 9.04,
    juryCount: 3,
    attendeeCount: 42,
    ...overrides,
  };
}

const SCALE: QuestionResult = {
  id: 'q1',
  type: 'Scale',
  text: '¿Qué tan clara fue la presentación?',
  scaleMin: 1,
  scaleMax: 5,
  answers: 42,
  yes: null,
  no: null,
  distribution: [
    { value: 2, count: 1 },
    { value: 4, count: 14 },
    { value: 5, count: 22 },
  ],
  texts: null,
};

const YES_NO: QuestionResult = {
  id: 'q2',
  type: 'YesNo',
  text: '¿Recomendarías esta feria?',
  scaleMin: null,
  scaleMax: null,
  answers: 42,
  yes: 36,
  no: 6,
  distribution: null,
  texts: null,
};

const OPEN: QuestionResult = {
  id: 'q3',
  type: 'Text',
  text: '¿Qué mejorarías para la próxima edición?',
  scaleMin: null,
  scaleMax: null,
  answers: 5,
  yes: null,
  no: null,
  distribution: null,
  texts: [
    'Más tiempo para preguntar.',
    'Mejor señal de internet.',
    'Ampliar el cupo de la tarde.',
    'Publicar el programa antes.',
    'Repetir las presentaciones destacadas.',
  ],
};

function dashboard(overrides: Partial<EventDashboardDto> = {}): EventDashboardDto {
  return {
    eventId: 'e1',
    eventName: 'FIET 2026',
    certificates: { attendance: 70, participation: 21, recognition: 7, total: 98 },
    registered: 184,
    attended: 131,
    ranking: [
      work(),
      work({
        workId: 'w2',
        title: 'Chatbot de bienestar',
        authorName: 'Sofía Herrera',
        position: 2,
        juryScore: null,
        juryCount: 0,
        finalScore: 8.5,
      }),
      work({
        workId: 'w3',
        title: 'Análisis de vibraciones',
        authorName: 'Camilo Ortiz',
        position: null,
        juryScore: null,
        attendeeScore: null,
        finalScore: null,
        juryCount: 0,
        attendeeCount: 0,
      }),
    ],
    questions: [SCALE, YES_NO, OPEN],
    generatedAt: '2026-12-07T15:16:00Z',
    ...overrides,
  };
}

describe('EventDashboardPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'admin/events/:eventId/dashboard', component: EventDashboardPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(data: EventDashboardDto = dashboard()): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/dashboard', EventDashboardPage);
    http.expectOne(URL).flush(data);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/[\s  ]+/g, ' ');
  const cards = () => [...root.querySelectorAll<HTMLElement>('.question')];
  /** The label or the figure of the n-th card of numbers. */
  const kpi = (index: number, part: 'label' | 'value') =>
    root.querySelectorAll('.kpi')[index].querySelector(`.kpi__${part}`)?.textContent?.trim();
  const rows = () => [...root.querySelectorAll<HTMLElement>('tbody tr')];
  const cells = (row: HTMLElement) =>
    [...row.querySelectorAll('td')].map((cell) =>
      (cell.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim().startsWith(label));

  it('says which fair it is and when the figures were worked out, in Colombia time', async () => {
    await open();

    expect(text()).toContain('Dashboard de la feria');
    // 15:16 UTC is 10:16 a. m. in Colombia (UTC−5).
    expect(text()).toContain('FIET 2026 · Actualizado el 7 de diciembre de 2026, 10:16 a. m.');
  });

  it('shows the turnout and the certificates', async () => {
    await open();

    expect(kpi(0, 'label')).toBe('Inscritos');
    expect(kpi(0, 'value')).toBe('184');
    expect(kpi(1, 'label')).toBe('Asistieron');
    expect(kpi(1, 'value')).toBe('131');
    expect(root.querySelectorAll('.kpi')[1].textContent).toContain('71 % de asistencia');
    expect(kpi(2, 'label')).toBe('Certificados generados');
    expect(kpi(2, 'value')).toBe('98');
    const chips = root.querySelectorAll('.kpi')[2].textContent!;
    expect(chips).toContain('Asistencia · 70');
    expect(chips).toContain('Participación · 21');
    expect(chips).toContain('Reconocimiento · 7');
    expect(root.querySelector('.gauge__fill')?.getAttribute('style')).toContain('71%');
  });

  it('does not divide by zero when nobody registered', async () => {
    await open(dashboard({ registered: 0, attended: 0 }));

    expect(text()).toContain('Todavía no hay inscritos');
    expect(root.querySelector('.gauge')).toBeNull();
  });

  it('prints the ranking with averages, how many people gave them and the final score', async () => {
    await open();

    expect(cells(rows()[0])).toEqual([
      '1',
      'Plataforma de monitoreo del aire',
      'Laura Gómez',
      '9,0 (3)',
      '9,1 (42)',
      '9,04',
    ]);
    // Without jury scores the attendees' part is the final score.
    expect(cells(rows()[1]).slice(3)).toEqual(['—', '9,1 (42)', '8,50']);
  });

  it('marks a work nobody scored as "Sin calificar", at the end and without position', async () => {
    await open();

    expect(cells(rows()[2])).toEqual([
      '—',
      'Análisis de vibraciones',
      'Camilo Ortiz',
      '—',
      '—',
      'Sin calificar',
    ]);
  });

  it('says there are no approved works yet', async () => {
    await open(dashboard({ ranking: [] }));

    expect(text()).toContain('Todavía no hay trabajos aprobados en esta feria.');
    expect(root.querySelector('table')).toBeNull();
  });

  it('draws a scale question with every value, also the ones nobody chose', async () => {
    await open();
    const [scale] = cards();

    expect(scale.textContent).toContain('Escala 1 a 5');
    expect(scale.textContent).toContain('¿Qué tan clara fue la presentación?');
    const bars = [...scale.querySelectorAll('.bar-row')].map((row) => ({
      label: row.querySelector('.bar-row__label')?.textContent?.trim(),
      count: row.querySelector('.bar-row__count')?.textContent?.trim(),
      width: row.querySelector('.bar__fill')?.getAttribute('style'),
    }));
    expect(bars.map((bar) => [bar.label, bar.count])).toEqual([
      ['1', '0'],
      ['2', '1'],
      ['3', '0'],
      ['4', '14'],
      ['5', '22'],
    ]);
    expect(bars[4].width).toContain('100%');
    expect(bars[3].width).toContain('64%');
    expect(bars[0].width).toContain('0%');
    expect(scale.textContent).toContain('42 respuestas');
  });

  it('draws a yes/no question with two bars', async () => {
    await open();
    const yesNo = cards()[1];

    expect(yesNo.textContent).toContain('Sí / No');
    const fills = [...yesNo.querySelectorAll('.bar__fill')];
    expect(fills).toHaveLength(2);
    expect(fills[0].classList).toContain('bar__fill--yes');
    expect(fills[1].classList).toContain('bar__fill--no');
    expect(yesNo.textContent).toContain('36');
    expect(yesNo.textContent).toContain('6');
  });

  it('shows a few written answers and a button for all of them', async () => {
    await open();
    const open3 = cards()[2];

    expect(open3.textContent).toContain('Respuesta abierta');
    expect([...open3.querySelectorAll('.texts li')].map((li) => li.textContent?.trim())).toEqual([
      '«Más tiempo para preguntar.»',
      '«Mejor señal de internet.»',
      '«Ampliar el cupo de la tarde.»',
    ]);
    expect(button('Mostrar todo')?.textContent?.trim()).toBe('Mostrar todo (5)');
  });

  it('opens every written answer in a window, anonymous, and closes it', async () => {
    await open();
    const dialog = root.querySelector('dialog')!;
    expect(dialog.textContent).not.toContain('Anónimas');

    button('Mostrar todo')!.click();
    harness.detectChanges();

    const content = (dialog.textContent ?? '').replace(/\s+/g, ' ');
    expect(content).toContain('¿Qué mejorarías para la próxima edición?');
    expect(content).toContain('5 respuestas');
    expect(content).toContain('Anónimas');
    expect(dialog.querySelectorAll('.texts--all li')).toHaveLength(5);
    expect(content).toContain('«Repetir las presentaciones destacadas.»');

    [...dialog.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Cerrar'))!
      .click();
    harness.detectChanges();
    expect(dialog.querySelectorAll('li')).toHaveLength(0);
  });

  it('shows all the answers on the card, without the button, when there are only a few', async () => {
    await open(dashboard({ questions: [{ ...OPEN, answers: 2, texts: ['Una.', 'Dos.'] }] }));

    expect(root.querySelectorAll('.texts li')).toHaveLength(2);
    expect(button('Mostrar todo')).toBeUndefined();
  });

  it('says a written question has no answers yet', async () => {
    await open(dashboard({ questions: [{ ...OPEN, answers: 0, texts: [] }] }));

    expect(text()).toContain('Todavía no hay respuestas.');
  });

  it('counts one answer in the singular', async () => {
    await open(dashboard({ questions: [{ ...YES_NO, answers: 1, yes: 1, no: 0 }] }));

    expect(text()).toContain('1 respuesta');
    expect(text()).not.toContain('1 respuestas');
  });

  it('explains that the fair has no evaluation questions and where to define them', async () => {
    await open(dashboard({ questions: [] }));

    expect(text()).toContain('Esta feria no tiene preguntas de evaluación.');
    expect(root.querySelector('a[href="/events/e1/evaluation"]')).not.toBeNull();
  });

  it('asks again when the figures are updated and shows the new ones', async () => {
    await open();
    expect(kpi(0, 'value')).toBe('184');

    button('Actualizar cifras')!.click();
    harness.detectChanges();
    http.expectOne(URL).flush(dashboard({ registered: 190, generatedAt: '2026-12-07T16:00:00Z' }));
    harness.detectChanges();

    expect(kpi(0, 'value')).toBe('190');
    expect(text()).toContain('Actualizado el 7 de diciembre de 2026, 11:00 a. m.');
  });

  it('keeps the figures on screen and says so when an update fails', async () => {
    await open();

    button('Actualizar cifras')!.click();
    http.expectOne(URL).flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();

    expect(text()).toContain('No se pudieron actualizar las cifras');
    expect(text()).toContain('Se muestran las anteriores.');
    expect(kpi(0, 'value')).toBe('184');
  });

  it('shows the backend error when the dashboard cannot be loaded', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/dashboard', EventDashboardPage);
    http.expectOne(URL).flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;

    expect(text()).toContain('No pudimos cargar el dashboard');
    expect(text()).toContain('No tienes permisos para realizar esta acción.');
    expect(button('Actualizar cifras')).toBeUndefined();
  });
});
