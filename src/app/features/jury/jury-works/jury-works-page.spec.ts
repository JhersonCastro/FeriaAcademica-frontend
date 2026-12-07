import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { JuryWorkDto, JuryWorksDto } from '../../../core/models/jury';
import { UserDto } from '../../../core/models/user';
import { WorkArtifactDto } from '../../../core/models/work';
import { JuryWorksPage } from './jury-works-page';

registerLocaleData(localeEsCo);

const URL = '/api/events/e1/jury/works';

const USER: UserDto = {
  id: 'u-julian',
  email: 'julian@test.edu.co',
  fullName: 'Julián Jurado',
  phoneNumber: null,
  birthDate: null,
  guardianName: null,
  guardianEmail: null,
  isSuperAdmin: false,
  isCoordinator: false,
  status: 'Active',
  createdAt: '2026-10-01T00:00:00Z',
  eventRoles: [{ eventId: 'e1', eventName: 'FIET 2026', role: 'Jury' }],
};

const DOCUMENT: WorkArtifactDto = {
  id: 'a1',
  type: 'Document',
  version: 1,
  attempt: 1,
  fileUrl: '/api/works/w1/files/f1',
  linkUrl: null,
  uploadedAt: '2026-11-20T15:00:00Z',
  fileName: 'informe_final.pdf',
  sizeBytes: 1_258_291,
  isFinal: false,
};

const LINK: WorkArtifactDto = {
  ...DOCUMENT,
  id: 'a2',
  type: 'Code',
  fileUrl: null,
  linkUrl: 'https://github.com/sherrera/chatbot',
  fileName: null,
  sizeBytes: null,
};

function work(overrides: Partial<JuryWorkDto> = {}): JuryWorkDto {
  return {
    workId: 'w1',
    title: 'Chatbot de bienestar estudiantil',
    summary: 'Asistente conversacional.',
    authorName: 'Sofía Herrera',
    isOwnWork: false,
    isReviewer: false,
    myScore: null,
    artifacts: [DOCUMENT, LINK],
    ...overrides,
  };
}

function jury(overrides: Partial<JuryWorksDto> = {}): JuryWorksDto {
  return {
    eventId: 'e1',
    canScore: true,
    evaluationStart: '2026-12-06T13:00:00Z',
    evaluationEnd: '2026-12-21T13:00:00Z',
    works: [work()],
    ...overrides,
  };
}

describe('JuryWorksPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'events/:eventId/jury', component: JuryWorksPage }]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService)
      .login({ email: USER.email, password: 'UnaClaveSegura1!', remember: false })
      .subscribe();
    http.expectOne('/api/auth/login').flush(USER);
  });

  afterEach(() => http.verify());

  async function open(data: JuryWorksDto): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/events/e1/jury', JuryWorksPage);
    http.expectOne(URL).flush(data);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  /** The page's text with the (narrow) no-break spaces of the date format turned into plain ones. */
  const text = () => (root.textContent ?? '').replace(/[\s\u00a0\u202f]+/g, ' ');

  const cards = () => [...root.querySelectorAll<HTMLElement>('li.work')];

  function radios(card: HTMLElement): HTMLInputElement[] {
    return [...card.querySelectorAll<HTMLInputElement>('input[type=radio]')];
  }

  function pick(card: HTMLElement, value: number): void {
    const radio = radios(card).find((item) => Number(item.value) === value)!;
    radio.click();
    harness.detectChanges();
  }

  function saveButton(card: HTMLElement): HTMLButtonElement | undefined {
    return [...card.querySelectorAll('button')].find((item) =>
      item.textContent?.includes('Guardar calificación'),
    );
  }

  it('lists the approved works with their author, summary and files', async () => {
    await open(jury());

    expect(text()).toContain('Julián Jurado · Trabajos aprobados por los profesores');
    expect(text()).toContain('Trabajos aprobados · 1');
    const [card] = cards();
    expect(card.textContent).toContain('Chatbot de bienestar estudiantil');
    expect(card.textContent).toContain('Autor: Sofía Herrera');
    expect(card.textContent).toContain('Asistente conversacional.');
    expect(card.textContent).toContain('Documento · v1');
    expect(card.textContent).toContain('informe_final.pdf');
    expect(card.textContent).toContain('1,2 MB');
    expect(card.textContent).toContain('github.com');
  });

  it('downloads an uploaded file and opens a link', async () => {
    await open(jury());

    const links = [...cards()[0].querySelectorAll<HTMLAnchorElement>('.artifact a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Descargar', 'Abrir']);
    expect(links[0].getAttribute('href')).toContain('/api/works/w1/files/f1');
    expect(links[1].getAttribute('href')).toBe('https://github.com/sherrera/chatbot');
    expect(links.every((link) => link.target === '_blank')).toBe(true);
  });

  it('says the evaluation is open and until when, in Colombia time', async () => {
    await open(jury());

    expect(text()).toContain('Evaluación abierta');
    // 2026-12-21T13:00Z is 8:00 a. m. in Colombia (UTC−5).
    expect(text()).toContain('21 de diciembre de 2026, 8:00 a. m. (hora de Colombia)');
  });

  it('shows the saved score and offers ten values', async () => {
    await open(jury({ works: [work({ myScore: 8 })] }));

    const [card] = cards();
    expect(radios(card)).toHaveLength(10);
    expect(radios(card).find((radio) => radio.checked)?.value).toBe('8');
    expect(card.textContent).toContain('Guardada · 8 / 10');
    expect(saveButton(card)).toBeUndefined();
  });

  it('saves a new score with PUT and then shows it as saved', async () => {
    await open(jury());
    const [card] = cards();
    expect(card.textContent).toContain('Sin calificar');
    expect(saveButton(card)).toBeUndefined();

    pick(card, 7);
    expect(card.textContent).toContain('Sin guardar');
    saveButton(card)!.click();
    harness.detectChanges();

    const request = http.expectOne(`${URL}/w1/score`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ score: 7 });
    request.flush(null, { status: 204, statusText: 'No Content' });
    harness.detectChanges();

    expect(card.textContent).toContain('Guardada · 7 / 10');
    expect(saveButton(card)).toBeUndefined();
    expect(radios(card).find((radio) => radio.checked)?.value).toBe('7');
  });

  it('changes a saved score and sends only that work', async () => {
    await open(
      jury({
        works: [work({ myScore: 8 }), work({ workId: 'w2', title: 'Otro trabajo', myScore: 5 })],
      }),
    );
    const [first, second] = cards();

    pick(first, 9);
    saveButton(first)!.click();
    http.expectOne(`${URL}/w1/score`).flush(null, { status: 204, statusText: 'No Content' });
    harness.detectChanges();

    expect(first.textContent).toContain('Guardada · 9 / 10');
    expect(second.textContent).toContain('Guardada · 5 / 10');
  });

  it('going back to the saved value leaves nothing to save', async () => {
    await open(jury({ works: [work({ myScore: 8 })] }));
    const [card] = cards();

    pick(card, 3);
    expect(saveButton(card)).toBeDefined();
    pick(card, 8);

    expect(saveButton(card)).toBeUndefined();
    expect(card.textContent).toContain('Guardada · 8 / 10');
  });

  it('explains why a score was refused and keeps the choice', async () => {
    await open(jury());
    const [card] = cards();

    pick(card, 4);
    saveButton(card)!.click();
    http.expectOne(`${URL}/w1/score`).flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'You cannot score a work you reviewed.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(card.querySelector('[role=alert]')?.textContent).toContain(
      'No puedes calificar un trabajo que revisaste.',
    );
    expect(radios(card).find((radio) => radio.checked)?.value).toBe('4');
    expect(saveButton(card)).toBeDefined();
  });

  it('gives no score for the own work', async () => {
    await open(jury({ works: [work({ isOwnWork: true, authorName: 'Julián Jurado' })] }));

    const [card] = cards();
    expect(card.textContent).toContain('Autor: Julián Jurado (tú)');
    expect(card.textContent).toContain('No puedes calificar tu propio trabajo.');
    expect(card.textContent).toContain('Tu trabajo');
    expect(radios(card)).toHaveLength(0);
    expect(saveButton(card)).toBeUndefined();
  });

  it('gives no score for a work the person reviewed', async () => {
    await open(jury({ works: [work({ isReviewer: true })] }));

    const [card] = cards();
    expect(card.textContent).toContain('No puedes calificar un trabajo que revisaste.');
    expect(card.textContent).toContain('Lo revisaste');
    expect(radios(card)).toHaveLength(0);
  });

  it('treats a backend that does not send isReviewer as "not the reviewer"', async () => {
    const { isReviewer: _omitted, ...withoutFlag } = work();
    await open(jury({ works: [withoutFlag] }));

    expect(radios(cards()[0])).toHaveLength(10);
  });

  describe('read-only', () => {
    it('before the stage opens: announces the dates and disables the scores', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
      try {
        await open(jury({ canScore: false, works: [work({ myScore: 8 })] }));
      } finally {
        vi.useRealTimers();
      }

      expect(text()).toContain('La evaluación aún no está abierta');
      expect(text()).toContain('6 de diciembre de 2026, 8:00 a. m.');
      expect(text()).toContain('21 de diciembre de 2026, 8:00 a. m.');
      const [card] = cards();
      expect(radios(card).every((radio) => radio.disabled)).toBe(true);
      expect(radios(card).find((radio) => radio.checked)?.value).toBe('8');
      expect(card.textContent).toContain('Disponible cuando abra la evaluación.');
      expect(saveButton(card)).toBeUndefined();
    });

    it('after the stage ends: says it ended', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-30T12:00:00Z'));
      try {
        await open(jury({ canScore: false }));
      } finally {
        vi.useRealTimers();
      }

      expect(text()).toContain('La evaluación terminó');
      expect(cards()[0].textContent).toContain('La evaluación terminó.');
    });

    it('when the fair closed inside the dates: says scoring stopped', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
      try {
        await open(jury({ canScore: false }));
      } finally {
        vi.useRealTimers();
      }

      expect(text()).toContain('La evaluación ya no está abierta');
      expect(radios(cards()[0]).every((radio) => radio.disabled)).toBe(true);
    });

    it('for a fair without evaluation dates: says it opens when the fair closes', async () => {
      await open(jury({ canScore: false, evaluationStart: null, evaluationEnd: null }));

      expect(text()).toContain('se abre cuando la feria se cierre');
    });
  });

  it('tells when there are no approved works yet', async () => {
    await open(jury({ works: [] }));

    expect(text()).toContain('Trabajos aprobados · 0');
    expect(text()).toContain('Todavía no hay trabajos aprobados en esta feria.');
  });

  it('shows the backend error when the person is not on the jury of the fair', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/events/e1/jury', JuryWorksPage);
    http.expectOne(URL).flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'Only a jury member of the event can score its works.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect((harness.routeNativeElement as HTMLElement).textContent).toContain(
      'Solo el jurado de la feria puede calificar sus trabajos.',
    );
  });
});
