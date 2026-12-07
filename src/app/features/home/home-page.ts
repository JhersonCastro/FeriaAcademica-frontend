import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ActiveEventStore } from '../../core/events/active-event.store';
import { EventTimeline } from '../../shared/ui/event-timeline/event-timeline';
import { RoleLabelPipe } from '../../shared/ui/role-label.pipe';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, DatePipe, RoleLabelPipe, EventTimeline],
  templateUrl: './home-page.html',
  host: { class: 'page-content' },
})
export class HomePage {
  private readonly auth = inject(AuthService);
  protected readonly activeEvents = inject(ActiveEventStore);

  protected readonly user = this.auth.user;
  protected readonly isSuperAdmin = this.auth.isSuperAdmin;
  protected readonly isCoordinator = this.auth.isCoordinator;
  protected readonly today = new Date();
  protected readonly firstName = computed(() => this.user()?.fullName.split(/\s+/)[0] ?? '');

  protected canTakeAttendance(eventId: string): boolean {
    return this.auth.canTakeAttendance(eventId);
  }
}
