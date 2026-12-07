import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import {
  NOTIFICATION_KIND_CHIPS,
  NotificationContext,
  describeNotification,
  notificationAction,
  notificationKind,
  relativeTime,
} from '../../core/notifications/notification-rules';
import { NotificationsStore } from '../../core/notifications/notifications.store';

type Filter = 'all' | 'unread';

/** HU-022: the notification centre; new ones arrive without reloading the page. */
@Component({
  selector: 'app-notifications-page',
  imports: [RouterLink],
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.css',
  host: { class: 'page-content' },
})
export class NotificationsPage {
  private readonly auth = inject(AuthService);
  protected readonly store = inject(NotificationsStore);
  protected readonly user = this.auth.user;
  protected readonly kindChips = NOTIFICATION_KIND_CHIPS;

  protected readonly filter = signal<Filter>('all');

  /** What the page knows about the person, so a notice only leads to a screen they can open. */
  private readonly context: NotificationContext = {
    hasRole: (eventId, role) => this.auth.hasEventRole(eventId, role),
  };

  protected readonly items = computed(() =>
    this.store.notifications().map((notification) => ({
      notification,
      view: describeNotification(notification),
      kind: notificationKind(notification),
      action: notificationAction(notification, this.context),
      when: relativeTime(notification.createdAt),
    })),
  );

  protected readonly visible = computed(() =>
    this.filter() === 'unread'
      ? this.items().filter((item) => !item.notification.isRead)
      : this.items(),
  );

  constructor() {
    this.store.refresh();
  }
}
