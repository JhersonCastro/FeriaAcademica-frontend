import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { EMPTY, Subscription, expand, reduce } from 'rxjs';
import { apiErrorMessage } from '../../../core/api/api-error';
import {
  AUDIT_METHODS,
  AUDIT_PAGE_SIZE,
  AUDIT_RESOURCES,
  EMPTY_FILTERS,
  filtersError,
  hasFilters,
  methodChip,
  methodMeaning,
  pageWindow,
  routeLabel,
  shortId,
  statusView,
  toAuditQuery,
  totalPages,
  userLabel,
} from '../../../core/audit/audit-rules';
import { AuditService } from '../../../core/audit/audit.service';
import { formatStageDateTime24 } from '../../../core/events/stage-plan';
import { AuditFilters, AuditLogDto } from '../../../core/models/audit';
import { PagedResult, UserListItem } from '../../../core/models/user';
import { UsersService } from '../../../core/users/users.service';

/** The backend gives at most this many users per page; the filter asks page after page. */
const USERS_PER_PAGE = 100;

/**
 * HU-064, super admin: who did what and how it ended. Read only: logins and writes, never bodies,
 * emails or passwords. The filters apply when "Filtrar" is pressed, and dates are Colombia's days.
 */
@Component({
  selector: 'app-audit-page',
  templateUrl: './audit-page.html',
  styleUrl: './audit-page.css',
  host: { class: 'page-content' },
})
export class AuditPage {
  private readonly audit = inject(AuditService);
  private readonly usersApi = inject(UsersService);
  private request: Subscription | null = null;

  protected readonly pageSize = AUDIT_PAGE_SIZE;
  protected readonly resources = AUDIT_RESOURCES;
  protected readonly methods = AUDIT_METHODS;
  protected readonly formatDate = formatStageDateTime24;
  protected readonly methodChip = methodChip;
  protected readonly methodMeaning = methodMeaning;
  protected readonly statusView = statusView;
  protected readonly userLabel = userLabel;
  protected readonly routeLabel = routeLabel;
  protected readonly shortId = shortId;

  /** What is typed in the filters, not applied until "Filtrar". */
  protected readonly draft = signal<AuditFilters>({ ...EMPTY_FILTERS });
  private readonly applied = signal<AuditFilters>({ ...EMPTY_FILTERS });
  protected readonly dateError = signal<string | null>(null);

  protected readonly people = signal<UserListItem[]>([]);

  protected readonly page = signal(1);
  protected readonly result = signal<PagedResult<AuditLogDto> | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly filtered = computed(() => hasFilters(this.applied()));
  protected readonly pages = computed(() => totalPages(this.result()?.total ?? 0, this.pageSize));
  protected readonly pageButtons = computed(() => pageWindow(this.page(), this.pages()));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.load();
    this.loadPeople();
  }

  protected onField(field: keyof AuditFilters, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.draft.update((draft) => ({ ...draft, [field]: value }));
    this.dateError.set(null);
  }

  protected apply(): void {
    const problem = filtersError(this.draft());
    this.dateError.set(problem);
    if (problem) {
      return;
    }
    this.applied.set({ ...this.draft() });
    this.page.set(1);
    this.load();
  }

  protected clear(): void {
    this.draft.set({ ...EMPTY_FILTERS });
    this.applied.set({ ...EMPTY_FILTERS });
    this.dateError.set(null);
    this.page.set(1);
    this.load();
  }

  protected goToPage(page: number): void {
    const target = Math.min(Math.max(1, page), this.pages());
    if (target === this.page()) {
      return;
    }
    this.page.set(target);
    this.load();
  }

  /** Asks for the page again, dropping the answer of a request that is still on its way. */
  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);
    this.request = this.audit.list(toAuditQuery(this.applied(), this.page())).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  /** Every account, for the "Usuario" filter; without it the filter just stays on "Todos". */
  private loadPeople(): void {
    const ask = (page: number) =>
      this.usersApi.list({ search: '', role: '', status: '', page, pageSize: USERS_PER_PAGE });
    ask(1)
      .pipe(
        expand((result) =>
          result.page * result.pageSize < result.total ? ask(result.page + 1) : EMPTY,
        ),
        reduce((all, result) => [...all, ...result.items], [] as UserListItem[]),
      )
      .subscribe({
        next: (all) =>
          this.people.set([...all].sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'))),
        error: () => this.people.set([]),
      });
  }
}
