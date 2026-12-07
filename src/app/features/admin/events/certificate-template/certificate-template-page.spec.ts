import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EventSummary } from '../../../../core/events/events.service';
import { CertificateTemplateDto } from '../../../../core/models/certificate';
import { CertificateTemplatePage } from './certificate-template-page';

const TEMPLATE_URL = '/api/events/e1/certificate-template';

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
  submissionDeadline: null,
};

const DEFAULT: CertificateTemplateDto = {
  title: 'CERTIFICADO',
  body: 'Se certifica que {nombre} cuenta con el certificado de {tipo} en el evento {feria}, emitido el {fecha}.',
  signerName: null,
  signerRole: null,
  isDefault: true,
};

const OWN: CertificateTemplateDto = {
  title: 'Certificado de {tipo}',
  body: 'Se certifica que {nombre} obtuvo el certificado de {tipo} en {feria}.',
  signerName: 'Dra. Ana María Pérez',
  signerRole: 'Decana de la Facultad',
  isDefault: false,
};

describe('CertificateTemplatePage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'admin/events/:eventId/certificate', component: CertificateTemplatePage },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(template: CertificateTemplateDto = DEFAULT): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/certificate', CertificateTemplatePage);
    http.expectOne('/api/events').flush([EVENT]);
    http.expectOne(TEMPLATE_URL).flush(template);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const field = (id: string) =>
    root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
  const preview = () =>
    root.querySelector('.certificate')!.textContent!.replace(/\s+/g, ' ').trim();

  function type(id: string, value: string): void {
    const element = field(id);
    element.value = value;
    element.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  function button(label: string): HTMLButtonElement | undefined {
    return [...root.querySelectorAll('button')].find((item) =>
      item.textContent?.trim().startsWith(label),
    );
  }

  function click(label: string): void {
    const target = button(label);
    expect(target, `button "${label}"`).toBeDefined();
    target!.click();
    harness.detectChanges();
  }

  it('opens with the default text and says it is the default one', async () => {
    await open();

    expect(text()).toContain('Plantilla por defecto');
    expect(field('template-title').value).toBe('CERTIFICADO');
    expect(field('template-body').value).toBe(DEFAULT.body);
    expect(field('template-signer-name').value).toBe('');
    expect(text()).toContain('11 / 100');
  });

  it('shows the preview with the fair and the kind filled in', async () => {
    await open(OWN);

    expect(text()).toContain('Plantilla personalizada');
    expect(preview()).toContain('Certificado de participación');
    expect(preview()).toContain(
      'Se certifica que Laura Valentina Muñoz Pino obtuvo el certificado de participación en FIET 2026.',
    );
    expect(preview()).toContain('Dra. Ana María Pérez');
    expect(preview()).toContain('Decana de la Facultad');
  });

  it('changes the kind of the preview', async () => {
    await open(OWN);

    click('Asistencia');
    expect(preview()).toContain('Certificado de asistencia');
    click('Reconocimiento');
    expect(preview()).toContain('Certificado de reconocimiento');
  });

  it('follows what is typed while it is valid', async () => {
    await open(OWN);

    type('template-title', 'Constancia de {tipo} · {feria}');

    expect(preview()).toContain('Constancia de participación · FIET 2026');
  });

  it('does not reflect a text that breaks a rule, and marks the counter', async () => {
    await open(OWN);

    type('template-body', 'Tu {trabajo} en {feria}');

    expect(preview()).not.toContain('{trabajo}');
    expect(preview()).toContain('Se certifica que Laura Valentina Muñoz Pino obtuvo');
    expect(root.querySelector('#template-body-counter')?.classList).toContain('counter--over');
  });

  it('inserts a marker where the caret is', async () => {
    await open(OWN);
    const body = field('template-body') as HTMLTextAreaElement;
    body.value = 'Hola , bienvenido';
    body.dispatchEvent(new Event('input'));
    body.setSelectionRange(5, 5);
    harness.detectChanges();

    click('{fecha}');

    expect(body.value).toBe('Hola {fecha}, bienvenido');
    expect(body.selectionStart).toBe(12);
  });

  it('explains a bad marker without sending anything', async () => {
    await open(OWN);
    type('template-body', 'Tu {trabajo}');

    click('Guardar plantilla');

    http.expectNone(TEMPLATE_URL);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('No se pudo guardar');
    expect(text()).toContain(
      'El marcador {trabajo} no es válido. Usa {nombre}, {feria}, {tipo} o {fecha}.',
    );
  });

  it('saves the trimmed text, leaving out an empty signer, and then shows it as the own template', async () => {
    await open();
    type('template-title', '  Certificado de {tipo}  ');
    type('template-body', 'Se certifica que {nombre} asistió a {feria}.');

    click('Guardar plantilla');
    const request = http.expectOne(TEMPLATE_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      title: 'Certificado de {tipo}',
      body: 'Se certifica que {nombre} asistió a {feria}.',
      signerName: null,
      signerRole: null,
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
    harness.detectChanges();

    expect(text()).toContain('Plantilla guardada.');
    expect(text()).toContain('Plantilla personalizada');
    expect(field('template-title').value).toBe('Certificado de {tipo}');
    expect(button('Guardar plantilla')!.disabled).toBe(true);
  });

  it('shows the backend message translated when it refuses the text', async () => {
    await open(OWN);
    type('template-title', 'Otro título');

    click('Guardar plantilla');
    http.expectOne(TEMPLATE_URL).flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'The certificate title can have at most 100 characters.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(text()).toContain('No se pudo guardar');
    expect(text()).toContain('El título del certificado puede tener hasta 100 caracteres.');
    expect(field('template-title').value).toBe('Otro título');
  });

  it('keeps the save button off until something changes, and discards the changes', async () => {
    await open(OWN);
    expect(button('Guardar plantilla')!.disabled).toBe(true);
    expect(button('Descartar cambios')!.disabled).toBe(true);

    type('template-signer-name', 'Otra persona');
    expect(button('Guardar plantilla')!.disabled).toBe(false);
    expect(preview()).toContain('Otra persona');

    click('Descartar cambios');
    expect(field('template-signer-name').value).toBe('Dra. Ana María Pérez');
    expect(preview()).toContain('Dra. Ana María Pérez');
    expect(button('Guardar plantilla')!.disabled).toBe(true);
  });

  it('shows the backend error when the template cannot be loaded', async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/events/e1/certificate', CertificateTemplatePage);
    http.expectOne('/api/events').flush([EVENT]);
    http.expectOne(TEMPLATE_URL).flush({}, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();

    expect((harness.routeNativeElement as HTMLElement).textContent).toContain(
      'No tienes permisos para realizar esta acción.',
    );
  });
});
