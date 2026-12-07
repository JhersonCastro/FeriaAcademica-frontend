import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventStageDto, EventSummary, StageType } from '../../../../core/events/events.service';
import { EventConfigPage } from './event-config-page';

const EVENT: EventSummary = {
  id: 'e1',
  institutionId: 'i1',
  name: 'Feria de prueba',
  status: 'Configuration',
  startDate: null,
  endDate: null,
  capacity: null,
  registered: 0,
  availableSeats: null,
  submissionDeadline: null,
};

/** A stage with dates; they only need to exist, the rules between stages are tested elsewhere. */
function dated(type: StageType): EventStageDto {
  return {
    type,
    status: 'Scheduled',
    startDate: '2099-01-01T13:00:00Z',
    endDate: '2099-01-02T13:00:00Z',
  };
}

const REQUIRED: StageType[] = [
  'Configuration',
  'Reception',
  'Admission',
  'Event',
  'Evaluation',
  'Results',
  'Publication',
];

describe('EventConfigPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'admin/events/:eventId', component: EventConfigPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  async function open(stages: EventStageDto[], event = EVENT): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1', EventConfigPage);
    http.expectOne('/api/events').flush([event]);
    http.expectOne('/api/events/e1/stages').flush(stages);
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  function button(root: HTMLElement, label: string): HTMLButtonElement | undefined {
    return [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  }

  function click(root: HTMLElement, label: string): void {
    const target = button(root, label);
    expect(target, `button "${label}"`).toBeDefined();
    target!.click();
    harness.detectChanges();
  }

  /** Opens a stage of the list of available stages in the form. */
  function choose(root: HTMLElement, name: string): void {
    const item = [...root.querySelectorAll<HTMLButtonElement>('.available__item')].find(
      (candidate) => candidate.querySelector('.available__name')?.textContent?.trim() === name,
    );
    expect(item, `stage "${name}"`).toBeDefined();
    item!.click();
    harness.detectChanges();
  }

  function type(root: HTMLElement, selector: string, value: string): void {
    const input = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  /** The names of the stages of the list that are blinking. */
  function blinking(root: HTMLElement): string[] {
    return [...root.querySelectorAll('.available__item.is-missing .available__name')].map(
      (name) => name.textContent?.trim() ?? '',
    );
  }

  it('marks the seven required stages with "* obligatoria"', async () => {
    const root = await open([]);

    expect(root.querySelectorAll('.available__required')).toHaveLength(7);
    expect(root.querySelector('.available__required')?.textContent?.trim()).toBe('* obligatoria');
  });

  it('does not publish while a required stage is missing: the missing ones blink twice', async () => {
    const root = await open([dated('Configuration'), dated('Registration')]);
    vi.useFakeTimers();

    button(root, 'Publicar feria')!.click();
    harness.detectChanges();
    expect(root.textContent).not.toContain('¿Publicar esta feria?');
    expect(root.textContent).toContain(
      'Para publicar faltan las etapas obligatorias: Recepción de trabajos, Admisión, Evento, ' +
        'Evaluación, Resultados, Publicación.',
    );

    vi.advanceTimersByTime(400);
    harness.detectChanges();
    expect(blinking(root)).toEqual([
      'Recepción de trabajos',
      'Admisión',
      'Evento',
      'Evaluación',
      'Resultados',
      'Publicación',
    ]);

    vi.advanceTimersByTime(1300);
    harness.detectChanges();
    expect(blinking(root)).toEqual([]);
    http.expectNone('/api/events/e1/publish');
  });

  it('counts a required stage without dates as missing', async () => {
    const root = await open([
      ...REQUIRED.filter((type) => type !== 'Event').map(dated),
      { type: 'Event', status: 'Scheduled', startDate: null, endDate: null },
    ]);

    button(root, 'Publicar feria')!.click();
    harness.detectChanges();

    expect(root.textContent).toContain('Para publicar faltan las etapas obligatorias: Evento.');
    expect(root.textContent).not.toContain('¿Publicar esta feria?');
  });

  it('asks for confirmation and publishes once every required stage has dates', async () => {
    const root = await open(REQUIRED.map(dated));

    button(root, 'Publicar feria')!.click();
    harness.detectChanges();
    expect(root.textContent).toContain('¿Publicar esta feria?');

    button(root, 'Sí, publicar')!.click();
    http.expectOne('/api/events/e1/publish').flush(null);
    http.expectOne('/api/events').flush([{ ...EVENT, status: 'Published' }]);
  });

  it('only lets a published fair lose its optional stages', async () => {
    const root = await open([...REQUIRED.map(dated), dated('Registration')], {
      ...EVENT,
      status: 'Published',
    });

    choose(root, 'Recepción de trabajos');
    expect(button(root, 'Quitar de la línea de tiempo')).toBeUndefined();
    choose(root, 'Inscripciones');
    expect(button(root, 'Quitar de la línea de tiempo')).toBeDefined();
  });

  it('saves several stages together when one cannot move without the other', async () => {
    const root = await open([
      {
        type: 'Reception',
        status: 'Scheduled',
        startDate: '2099-03-01T13:00:00Z',
        endDate: '2099-03-10T22:00:00Z',
      },
      {
        type: 'Admission',
        status: 'Scheduled',
        startDate: '2099-03-01T13:00:00Z',
        endDate: '2099-03-15T22:00:00Z',
      },
    ]);

    // Reception alone cannot start on the 5th: Admission must start the same day.
    choose(root, 'Recepción de trabajos');
    type(root, '#stage-start-date', '2099-03-05');
    expect(button(root, 'Guardar etapa')!.disabled).toBe(true);

    click(root, 'Cambiar junto con otras etapas');
    expect(root.textContent).toContain('Cambios sin guardar: «Recepción de trabajos»');
    expect(button(root, 'Guardar cambios')!.disabled).toBe(true);

    choose(root, 'Admisión');
    type(root, '#stage-start-date', '2099-03-05');
    expect(root.textContent).toContain('Cambios sin guardar: «Recepción de trabajos», «Admisión»');

    click(root, 'Guardar cambios');
    const request = http.expectOne('/api/events/e1/stages');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      stages: [
        {
          type: 'Reception',
          startDate: '2099-03-05T13:00:00.000Z',
          endDate: '2099-03-10T22:00:00.000Z',
        },
        {
          type: 'Admission',
          startDate: '2099-03-05T13:00:00.000Z',
          endDate: '2099-03-15T22:00:00.000Z',
        },
      ],
    });
    request.flush(null);
    http.expectOne('/api/events/e1/stages').flush([]);
    http.expectOne('/api/events').flush([EVENT]);
    harness.detectChanges();
    expect(root.textContent).toContain('Se guardaron 2 etapas juntas.');
    expect(root.textContent).not.toContain('Cambios sin guardar');
  });

  it('cancels a fair only with a reason', async () => {
    const root = await open([]);

    click(root, 'Cancelar feria');
    expect(root.textContent).toContain('¿Cancelar esta feria?');
    click(root, 'Sí, cancelar feria');
    expect(root.textContent).toContain('Escribe el motivo de la cancelación.');
    http.expectNone('/api/events/e1/cancel');

    type(root, '#cancel-reason', '  Se cruzó con el paro estudiantil.  ');
    click(root, 'Sí, cancelar feria');
    const request = http.expectOne('/api/events/e1/cancel');
    expect(request.request.body).toEqual({ reason: 'Se cruzó con el paro estudiantil.' });
    request.flush(null);
    http
      .expectOne('/api/events')
      .flush([
        { ...EVENT, status: 'Cancelled', cancellationReason: 'Se cruzó con el paro estudiantil.' },
      ]);
    harness.detectChanges();

    expect(root.textContent).toContain('La feria quedó cancelada.');
    expect(root.textContent).toContain('Motivo: Se cruzó con el paro estudiantil.');
    expect(button(root, 'Cancelar feria')).toBeUndefined();
  });

  describe('closing a fair', () => {
    const published: EventSummary = { ...EVENT, status: 'Published' };
    const text = (root: HTMLElement) => (root.textContent ?? '').replace(/\s+/g, ' ');

    it('says before asking that closing also ends the evaluation', async () => {
      const root = await open([], published);

      expect(text(root)).toContain('Al cerrarla se detienen las inscripciones y la evaluación');
      click(root, 'Cerrar feria');

      expect(text(root)).toContain('¿Cerrar esta feria?');
      expect(text(root)).toContain('Esta acción no se puede deshacer');
      expect(text(root)).toContain(
        'termina la evaluación: asistentes y jurado ya no podrán calificar, aunque la etapa de evaluación tenga fechas pendientes.',
      );
    });

    it('closes only after confirming, and the notice repeats that the evaluation stops', async () => {
      const root = await open([], published);

      click(root, 'Cerrar feria');
      http.expectNone('/api/events/e1/close');
      click(root, 'Sí, cerrar');
      http.expectOne('/api/events/e1/close').flush(null);
      http.expectOne('/api/events').flush([{ ...published, status: 'Closed' }]);
      harness.detectChanges();

      expect(text(root)).toContain('La feria quedó cerrada');
      expect(text(root)).toContain('se detienen las inscripciones y la evaluación');
    });
  });

  it('archives a closed fair', async () => {
    const root = await open([], { ...EVENT, status: 'Closed' });

    expect(button(root, 'Cancelar feria')).toBeUndefined();
    click(root, 'Archivar feria');
    click(root, 'Sí, archivar');
    http.expectOne('/api/events/e1/archive').flush(null);
    http.expectOne('/api/events').flush([{ ...EVENT, status: 'Archived' }]);
    harness.detectChanges();

    expect(root.textContent).toContain('La feria quedó archivada.');
  });
});
