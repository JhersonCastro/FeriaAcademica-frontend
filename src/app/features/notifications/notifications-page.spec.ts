import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationDto } from '../../core/models/notification';
import { EventRole } from '../../core/models/user';
import { NotificationsStore } from '../../core/notifications/notifications.store';
import { NotificationsPage } from './notifications-page';

const HOUR = 3_600_000;

function notification(overrides: Partial<NotificationDto> & { id: string }): NotificationDto {
  return {
    eventId: 'e1',
    type: 'WorkSubmitted',
    message: 'The work "Chatbot" was submitted for your review.',
    isRead: false,
    createdAt: new Date(Date.now() - 2 * HOUR).toISOString(),
    ...overrides,
  };
}

const CLOSING = notification({
  id: 'n1',
  type: 'StageClosing',
  message: 'The Admission stage closes at 2026-12-12T15:16:01Z.',
});
const FINAL = notification({
  id: 'n2',
  type: 'FinalVersionSubmitted',
  message: 'The final version of "Plataforma de aire" was submitted.',
  createdAt: new Date(Date.now() - 5 * HOUR).toISOString(),
});
const READ = notification({
  id: 'n3',
  isRead: true,
  createdAt: new Date(Date.now() - 49 * HOUR).toISOString(),
});

describe('NotificationsPage', () => {
  let notifications: ReturnType<typeof signal<NotificationDto[]>>;
  let store: {
    notifications: typeof notifications;
    loaded: ReturnType<typeof signal<boolean>>;
    errorMessage: ReturnType<typeof signal<string | null>>;
    unreadCount: ReturnType<typeof computed<number>>;
    refresh: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
    markAllAsRead: ReturnType<typeof vi.fn>;
  };
  let harness: RouterTestingHarness;
  let root: HTMLElement;
  let roles: EventRole[] = [];

  beforeEach(() => {
    roles = [];
    notifications = signal<NotificationDto[]>([]);
    store = {
      notifications,
      loaded: signal(true),
      errorMessage: signal<string | null>(null),
      unreadCount: computed(() => notifications().filter((n) => !n.isRead).length),
      refresh: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'notifications', component: NotificationsPage }]),
        { provide: NotificationsStore, useValue: store },
        {
          provide: AuthService,
          useValue: {
            user: signal({ fullName: 'Diana Patricia Cerón Muñoz' }),
            hasEventRole: (eventId: string, role: EventRole) =>
              eventId === 'e1' && roles.includes(role),
          },
        },
      ],
    });
  });

  async function open(items: NotificationDto[]): Promise<void> {
    notifications.set(items);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/notifications', NotificationsPage);
    harness.detectChanges();
    root = harness.routeNativeElement as HTMLElement;
  }

  const text = () => (root.textContent ?? '').replace(/\s+/g, ' ');
  const rows = () => [...root.querySelectorAll<HTMLElement>('li.notification')];
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim().startsWith(label));

  it('asks the store for the latest notifications when it opens', async () => {
    await open([]);

    expect(store.refresh).toHaveBeenCalled();
  });

  it('counts what is unread under the title', async () => {
    await open([CLOSING, FINAL, READ]);

    expect(text()).toContain('Diana Patricia Cerón Muñoz · 2 sin leer');
  });

  it('says everything is up to date when there is nothing unread', async () => {
    await open([READ]);

    expect(text()).toContain('Todo al día');
  });

  it('shows each notice with its kind, how long ago it came and what to do', async () => {
    roles = ['Teacher'];
    await open([CLOSING, FINAL, READ]);

    const [closing, final, read] = rows();
    expect(closing.textContent).toContain('Cierra la etapa de Admisión');
    expect(closing.textContent).toContain('Aviso');
    expect(closing.textContent).toContain('hace 2 h');
    expect(closing.querySelector('a')?.textContent?.trim()).toBe('Ir a revisar trabajos');
    expect(closing.querySelector('a')?.getAttribute('href')).toBe('/reviews');

    expect(final.textContent).toContain('Versión final recibida');
    expect(final.textContent).toContain('Entrega');
    expect(final.querySelector('a')?.getAttribute('href')).toBe('/reviews/approved');

    expect(read.textContent).toContain('hace 2 días');
    expect(read.textContent).toContain('Revisión');
  });

  it('sends the evaluation notice of a jury member to the scoring page', async () => {
    const evaluation = notification({
      id: 'n4',
      type: 'StageClosing',
      message: 'The Evaluation stage closes at 2026-12-12T15:16:01Z.',
    });

    roles = ['Jury'];
    await open([evaluation]);
    expect(rows()[0].querySelector('a')?.getAttribute('href')).toBe('/events/e1/jury');
    expect(rows()[0].querySelector('a')?.textContent?.trim()).toBe('Ir a calificar trabajos');
  });

  it('sends the evaluation notice of anybody else to the list of works to evaluate', async () => {
    const evaluation = notification({
      id: 'n4',
      type: 'StageClosing',
      message: 'The Evaluation stage closes at 2026-12-12T15:16:01Z.',
    });

    roles = ['Attendee'];
    await open([evaluation]);
    expect(rows()[0].querySelector('a')?.getAttribute('href')).toBe('/evaluate');
  });

  it('shows a stage notice without a button to somebody who does not work in that stage', async () => {
    // A coordinator gets the notice of the Admission stage but cannot open the reviews.
    await open([CLOSING]);

    expect(rows()[0].textContent).toContain('Cierra la etapa de Admisión');
    expect(rows()[0].querySelector('a')).toBeNull();
  });

  it('marks everything as read with one call', async () => {
    await open([CLOSING, FINAL]);

    button('Marcar todas como leídas')!.click();

    expect(store.markAllAsRead).toHaveBeenCalledTimes(1);
  });

  it('keeps that button off when there is nothing unread', async () => {
    await open([READ]);

    expect((button('Marcar todas como leídas') as HTMLButtonElement).disabled).toBe(true);
  });

  it('marks one as read, only on the unread ones', async () => {
    await open([CLOSING, READ]);
    const [unread, read] = rows();

    expect(read.textContent).not.toContain('Marcar como leída');
    [...unread.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Marcar como leída'))!
      .click();

    expect(store.markAsRead).toHaveBeenCalledWith('n1');
  });

  it('filters the unread ones and counts both groups', async () => {
    await open([CLOSING, FINAL, READ]);
    expect(button('Todas')!.textContent).toContain('3');
    expect(button('Sin leer')!.textContent).toContain('2');
    expect(rows()).toHaveLength(3);

    button('Sin leer')!.click();
    harness.detectChanges();
    expect(rows()).toHaveLength(2);
    expect(rows().every((row) => row.classList.contains('notification--unread'))).toBe(true);

    button('Todas')!.click();
    harness.detectChanges();
    expect(rows()).toHaveLength(3);
  });

  it('says there is nothing unread when the filter leaves no rows', async () => {
    await open([READ]);

    button('Sin leer')!.click();
    harness.detectChanges();

    expect(rows()).toHaveLength(0);
    expect(text()).toContain('No tienes notificaciones sin leer.');
  });

  it('says there are no notifications at all', async () => {
    await open([]);

    expect(text()).toContain('Aún no tienes notificaciones.');
  });

  it('explains when the stage closing notices come and in which time zone', async () => {
    await open([READ]);

    expect(text()).toContain('Avisos de cierre de etapa');
    expect(text()).toContain('3 días antes del cierre');
    expect(text()).toContain('hora de Colombia');
  });
});
