import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RegisterPage } from './register-page';

@Component({ template: '' })
class LoginStub {}

const STRONG = 'UnaClaveSegura1!';

describe('RegisterPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'register', component: RegisterPage },
          { path: 'login', component: LoginStub },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/register', RegisterPage);
    root = harness.routeNativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const input = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;
  const submitButton = () => root.querySelector<HTMLButtonElement>('button[type=submit]')!;

  function type(id: string, value: string): void {
    const element = input(id);
    element.value = value;
    element.dispatchEvent(new Event('input'));
  }

  function fill(
    overrides: Partial<Record<'name' | 'email' | 'password' | 'confirmation', string>> = {},
  ) {
    type('register-name', overrides.name ?? '  Laura Valentina Muñoz Pino ');
    type('register-email', overrides.email ?? ' laura.munoz@unicauca.edu.co ');
    type('register-password', overrides.password ?? STRONG);
    type('register-confirmation', overrides.confirmation ?? overrides.password ?? STRONG);
  }

  function accept(): void {
    input('register-name'); // keep the form attached
    const policy = root.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    policy.click();
  }

  function submit(): void {
    submitButton().click();
    harness.detectChanges();
  }

  it('says the account is born active and without roles', () => {
    expect(text()).toContain('Tu cuenta nace activa y sin roles');
    expect(text()).toContain('un profesor debe invitarte');
    expect(text()).toContain('¿Ya tienes cuenta?');
    expect(root.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('asks for everything before sending anything', () => {
    submit();

    http.expectNone('/api/auth/register');
    expect(text()).toContain('Ingresa tu nombre completo.');
    expect(text()).toContain('Ingresa tu correo electrónico.');
    expect(text()).toContain('Confirma tu contraseña.');
    expect(text()).toContain('Acepta la política de tratamiento de datos');
  });

  it('does not send a weak password', () => {
    fill({ password: 'corta', confirmation: 'corta' });
    accept();
    submit();

    http.expectNone('/api/auth/register');
  });

  it('flags a confirmation that does not match', () => {
    fill({ confirmation: 'OtraClaveSegura2!' });
    accept();
    submit();

    http.expectNone('/api/auth/register');
    expect(text()).toContain('Las contraseñas no coinciden.');
  });

  it('creates the account and sends the person to the login with their email', async () => {
    fill();
    accept();
    submit();

    const request = http.expectOne('/api/auth/register');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      fullName: 'Laura Valentina Muñoz Pino',
      email: 'laura.munoz@unicauca.edu.co',
      password: STRONG,
    });
    request.flush({ id: 'u1' }, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();

    const router = TestBed.inject(Router);
    expect(router.url).toContain('/login');
    expect(router.url).toContain('notice=account-created');
    expect(router.url).toContain('email=laura.munoz@unicauca.edu.co');
  });

  it('explains that the email is already taken and lets the person try again', () => {
    fill();
    accept();
    submit();

    http.expectOne('/api/auth/register').flush(
      {
        title: 'Business rule violation',
        status: 400,
        detail: 'A user with this email already exists.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(text()).toContain('Ya existe un usuario con este correo.');
    expect(submitButton().disabled).toBe(false);
  });

  it('stops at the sign-up limit with the 429 message and a disabled button', () => {
    fill();
    accept();
    submit();

    http
      .expectOne('/api/auth/register')
      .flush(null, { status: 429, statusText: 'Too Many Requests' });
    harness.detectChanges();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('Demasiados intentos');
    expect(text()).toContain('Se alcanzó el límite de 10 cuentas por hora desde esta red.');
    expect(text()).not.toContain('Tu cuenta nace activa y sin roles');
    expect(submitButton().disabled).toBe(true);

    submitButton().click();
    http.expectNone('/api/auth/register');
  });
});
