import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { apiErrorMessage } from '../../../../core/api/api-error';
import { AuthService } from '../../../../core/auth/auth.service';
import { groupRolesByEvent } from '../../../../core/events/active-event.store';
import { UserDto, UserStatus } from '../../../../core/models/user';
import { UsersService } from '../../../../core/users/users.service';
import { RoleLabelPipe } from '../../../../shared/ui/role-label.pipe';
import { StatusChip } from '../../../../shared/ui/status-chip/status-chip';

const PAGE_NOTICES: Record<string, string> = {
  created:
    'Usuario creado. La cuenta queda pendiente hasta que la persona defina su contraseña con el enlace que le enviamos por correo.',
  updated: 'Los datos del usuario se guardaron.',
};

const STATUS_NOTICES: Record<UserStatus, string> = {
  Active: 'La cuenta quedó activa.',
  Pending:
    'La cuenta se reactivó y quedó pendiente: la persona aún debe definir su contraseña.',
  Inactive:
    'La cuenta quedó desactivada. Sus sesiones abiertas se cerrarán en menos de un minuto.',
};

@Component({
  selector: 'app-user-detail-page',
  imports: [RouterLink, DatePipe, RoleLabelPipe, StatusChip],
  templateUrl: './user-detail-page.html',
  host: { class: 'page-content' },
})
export class UserDetailPage {
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly snapshot = inject(ActivatedRoute).snapshot;
  private readonly userId = this.snapshot.paramMap.get('id') ?? '';

  protected readonly user = signal<UserDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly notice = signal<string | null>(
    PAGE_NOTICES[this.snapshot.queryParamMap.get('notice') ?? ''] ?? null,
  );
  protected readonly actionError = signal<string | null>(null);
  protected readonly confirmingDeactivation = signal(false);
  protected readonly changingStatus = signal(false);

  protected readonly isSelf = computed(() => this.auth.user()?.id === this.user()?.id);
  protected readonly events = computed(() => groupRolesByEvent(this.user()?.eventRoles ?? []));

  protected readonly changingCoordinator = signal(false);
  /** First name, for the notice about the session that closes. */
  protected readonly firstName = computed(() => this.user()?.fullName.split(/\s+/)[0] ?? '');

  constructor() {
    this.users.get(this.userId).subscribe({
      next: (user) => {
        this.user.set(user);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  /** Deactivating asks for confirmation first; activating does not. */
  protected changeStatus(): void {
    const user = this.user();
    if (!user) {
      return;
    }
    const activating = user.status === 'Inactive';
    if (!activating && !this.confirmingDeactivation()) {
      this.confirmingDeactivation.set(true);
      return;
    }

    this.changingStatus.set(true);
    this.actionError.set(null);
    this.notice.set(null);
    (activating ? this.users.activate(user.id) : this.users.deactivate(user.id))
      .pipe(switchMap(() => this.users.get(user.id)))
      .subscribe({
        next: (updated) => {
          this.user.set(updated);
          this.changingStatus.set(false);
          this.confirmingDeactivation.set(false);
          this.notice.set(STATUS_NOTICES[updated.status]);
        },
        error: (error: unknown) => {
          this.changingStatus.set(false);
          this.confirmingDeactivation.set(false);
          this.actionError.set(apiErrorMessage(error));
        },
      });
  }

  /**
   * Names or removes the global coordinator. The backend closes that person's open sessions within
   * a minute, so they must sign in again to see the change.
   */
  protected setCoordinator(isCoordinator: boolean): void {
    const user = this.user();
    if (!user || this.changingCoordinator()) {
      return;
    }
    this.changingCoordinator.set(true);
    this.actionError.set(null);
    this.notice.set(null);
    this.users
      .setCoordinator(user.id, isCoordinator)
      .pipe(switchMap(() => this.users.get(user.id)))
      .subscribe({
        next: (updated) => {
          this.user.set(updated);
          this.changingCoordinator.set(false);
          this.notice.set(
            updated.isCoordinator
              ? `${updated.fullName} ahora es coordinador. Debe volver a iniciar sesión para verlo.`
              : `${updated.fullName} ya no es coordinador. Debe volver a iniciar sesión para verlo.`,
          );
        },
        error: (error: unknown) => {
          this.changingCoordinator.set(false);
          this.actionError.set(apiErrorMessage(error));
        },
      });
  }
}
