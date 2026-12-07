import { Injectable, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { EventRole, EventRoleAssignment } from '../models/user';
import { EventSummary, EventsService } from './events.service';

export interface UserEvent {
  eventId: string;
  eventName: string;
  roles: EventRole[];
}

const STORAGE_KEY = 'feria.activeEventId';

/**
 * The events a list of role assignments belongs to. The `Coordinator` rows that existed before the
 * role became global are ignored: they say nothing about what the person does in that event now.
 */
export function groupRolesByEvent(assignments: readonly EventRoleAssignment[]): UserEvent[] {
  const byEvent = new Map<string, UserEvent>();
  for (const { eventId, eventName, role } of assignments) {
    if (role === 'Coordinator') {
      continue;
    }
    const id = String(eventId);
    const event = byEvent.get(id) ?? { eventId: id, eventName, roles: [] };
    event.roles.push(role);
    byEvent.set(id, event);
  }
  return [...byEvent.values()];
}

/** The event ("feria activa") the signed-in user is currently working on. */
@Injectable({ providedIn: 'root' })
export class ActiveEventStore {
  private readonly auth = inject(AuthService);
  private readonly eventsApi = inject(EventsService);
  private readonly selectedId = signal<string | null>(readStoredId());
  private readonly reloads = signal(0);

  /** Every fair, only for the coordinator: it has no per-event roles to take them from. */
  private readonly allEvents = toSignal(
    toObservable(computed(() => [this.auth.isCoordinator(), this.reloads()] as const)).pipe(
      switchMap(([coordinator]) =>
        coordinator
          ? this.eventsApi.list().pipe(catchError(() => of([] as EventSummary[])))
          : of([] as EventSummary[]),
      ),
    ),
    { initialValue: [] as EventSummary[] },
  );

  /**
   * The fairs the person can work on: those where they hold a role and, for the coordinator, all of
   * them (with the roles they hold there, if any).
   */
  readonly events = computed<UserEvent[]>(() => {
    const own = groupRolesByEvent(this.auth.user()?.eventRoles ?? []);
    if (!this.auth.isCoordinator()) {
      return own;
    }
    const ownById = new Map(own.map((event) => [event.eventId, event]));
    return this.allEvents().map(
      (event) => ownById.get(event.id) ?? { eventId: event.id, eventName: event.name, roles: [] },
    );
  });

  readonly activeEvent = computed<UserEvent | null>(() => {
    const events = this.events();
    return events.find((event) => event.eventId === this.selectedId()) ?? events[0] ?? null;
  });

  select(eventId: string): void {
    this.selectedId.set(eventId);
    try {
      localStorage.setItem(STORAGE_KEY, eventId);
    } catch {
      // Storage unavailable (private mode): the choice just isn't remembered.
    }
  }

  /** Asks again for the fairs of a coordinator, e.g. after creating one. */
  refresh(): void {
    this.reloads.update((count) => count + 1);
  }
}

function readStoredId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
