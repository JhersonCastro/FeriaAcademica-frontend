import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { apiErrorMessage } from '../../../../core/api/api-error';
import { EventSummary, EventsService } from '../../../../core/events/events.service';
import { EVENT_ROLE_LABELS, TEAM_ROLES } from '../../../../core/models/labels';
import { EventRoleMember, TeamRole, UserListItem } from '../../../../core/models/user';
import { UsersService } from '../../../../core/users/users.service';
import { TeamFilter, matchesFilter, memberCounts, teamMembers } from './team-rules';

/** Letters needed before the people search starts. */
const MIN_SEARCH_LENGTH = 2;
const SEARCH_DELAY_MS = 300;
const SEARCH_RESULTS = 8;

/**
 * Coordinator: the team of a fair. Lists who is a teacher or a jury member of it, takes them out
 * and gives the role to somebody else. The coordinator itself is global (it is named from Usuarios).
 */
@Component({
  selector: 'app-event-team-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './event-team-page.html',
  styleUrl: './event-team-page.css',
  host: { class: 'page-content' },
})
export class EventTeamPage {
  private readonly eventsApi = inject(EventsService);
  private readonly usersApi = inject(UsersService);
  protected readonly eventId = inject(ActivatedRoute).snapshot.paramMap.get('eventId') ?? '';

  protected readonly teamRoles = TEAM_ROLES;
  protected readonly roleLabels = EVENT_ROLE_LABELS;

  protected readonly event = signal<EventSummary | null>(null);
  protected readonly members = signal<EventRoleMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly filter = signal<TeamFilter>('all');
  protected readonly team = computed(() => teamMembers(this.members()));
  protected readonly counts = computed(() => memberCounts(this.team()));
  protected readonly visible = computed(() =>
    this.team().filter((member) => matchesFilter(member, this.filter())),
  );

  protected readonly notice = signal<string | null>(null);

  // Assign
  protected readonly role = signal<TeamRole>('Jury');
  protected readonly term = signal('');
  protected readonly searching = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly selected = signal<UserListItem | null>(null);
  protected readonly assigning = signal(false);
  protected readonly assignError = signal<string | null>(null);

  private readonly found = toSignal(
    toObservable(this.term).pipe(
      debounceTime(SEARCH_DELAY_MS),
      distinctUntilChanged(),
      tap(() => this.searchError.set(null)),
      switchMap((term) => {
        const text = term.trim();
        if (text.length < MIN_SEARCH_LENGTH) {
          this.searching.set(false);
          return of([] as UserListItem[]);
        }
        this.searching.set(true);
        return this.usersApi
          .list({ search: text, role: '', status: 'Active', page: 1, pageSize: SEARCH_RESULTS })
          .pipe(
            map((page) => page.items),
            catchError((error: unknown) => {
              this.searchError.set(apiErrorMessage(error));
              return of([] as UserListItem[]);
            }),
            tap(() => this.searching.set(false)),
          );
      }),
    ),
    { initialValue: [] as UserListItem[] },
  );

  /** The search results without the people who already have the chosen role in this fair. */
  protected readonly results = computed(() => {
    const role = this.role();
    const taken = new Set(
      this.members()
        .filter((member) => member.role === role)
        .map((member) => member.userId),
    );
    return this.found().filter((user) => !taken.has(user.id));
  });
  protected readonly searchedEnough = computed(
    () => this.term().trim().length >= MIN_SEARCH_LENGTH,
  );

  // Remove
  protected readonly removing = signal<EventRoleMember | null>(null);
  protected readonly removeBusy = signal(false);
  protected readonly removeError = signal<string | null>(null);
  private readonly removeDialog = viewChild<ElementRef<HTMLDialogElement>>('removeDialog');

  constructor() {
    this.eventsApi.list().subscribe({
      next: (events) => this.event.set(events.find((event) => event.id === this.eventId) ?? null),
      error: () => this.event.set(null),
    });
    this.loadMembers();

    // The native dialog traps focus and closes with Escape; this keeps it in step with `removing`.
    effect(() => {
      const dialog = this.removeDialog()?.nativeElement;
      if (!dialog || typeof dialog.showModal !== 'function') {
        return;
      }
      if (this.removing() && !dialog.open) {
        dialog.showModal();
      } else if (!this.removing() && dialog.open) {
        dialog.close();
      }
    });
  }

  protected setFilter(filter: TeamFilter): void {
    this.filter.set(filter);
  }

  protected setRole(role: string): void {
    this.role.set(role as TeamRole);
    this.selected.set(null);
  }

  protected setTerm(value: string): void {
    this.term.set(value);
    const selected = this.selected();
    if (selected && !this.found().some((user) => user.id === selected.id)) {
      this.selected.set(null);
    }
  }

  protected select(user: UserListItem): void {
    this.selected.set(user);
    this.assignError.set(null);
  }

  protected assign(): void {
    const user = this.selected();
    if (!user || this.assigning()) {
      return;
    }
    const role = this.role();
    this.assigning.set(true);
    this.assignError.set(null);
    this.notice.set(null);
    this.eventsApi
      .assignRole(this.eventId, { userId: user.id, role })
      .pipe(switchMap(() => this.eventsApi.roles(this.eventId)))
      .subscribe({
        next: (members) => {
          this.members.set(members);
          this.assigning.set(false);
          this.selected.set(null);
          this.term.set('');
          this.notice.set(
            `${user.fullName} quedó como ${EVENT_ROLE_LABELS[role].toLowerCase()} de la feria.`,
          );
        },
        error: (error: unknown) => {
          this.assigning.set(false);
          this.assignError.set(apiErrorMessage(error));
        },
      });
  }

  protected askRemove(member: EventRoleMember): void {
    this.removeError.set(null);
    this.removing.set(member);
  }

  protected cancelRemove(): void {
    if (!this.removeBusy()) {
      this.removing.set(null);
    }
  }

  protected confirmRemove(): void {
    const member = this.removing();
    if (!member || this.removeBusy()) {
      return;
    }
    this.removeBusy.set(true);
    this.removeError.set(null);
    this.notice.set(null);
    this.eventsApi
      .removeRole(this.eventId, member.userId, member.role as TeamRole)
      .pipe(switchMap(() => this.eventsApi.roles(this.eventId)))
      .subscribe({
        next: (members) => {
          this.members.set(members);
          this.removeBusy.set(false);
          this.removing.set(null);
          this.notice.set(
            `${member.fullName} ya no es ${EVENT_ROLE_LABELS[member.role].toLowerCase()} de la feria.`,
          );
        },
        error: (error: unknown) => {
          this.removeBusy.set(false);
          this.removeError.set(apiErrorMessage(error));
        },
      });
  }

  private loadMembers(): void {
    this.loading.set(true);
    this.eventsApi.roles(this.eventId).subscribe({
      next: (members) => {
        this.members.set(members);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }
}
