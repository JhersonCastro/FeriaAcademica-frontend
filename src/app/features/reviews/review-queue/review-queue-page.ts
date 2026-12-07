import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { EventsService } from '../../../core/events/events.service';
import { admissionEnd, formatStageDate, hasPassed } from '../../../core/events/stage-plan';
import { AssignedWorkDto } from '../../../core/models/work';
import {
  WORK_STATUS_CHIPS,
  WORK_STATUS_LABELS,
  queuePositionOf,
} from '../../../core/works/work-rules';
import { ReviewsService } from '../../../core/works/works.service';
import { ReviewTabs } from '../review-tabs/review-tabs';

/** What the queue says about the Admission stage of a work's fair. */
interface Admission {
  /** When it ends, or `null` when the fair has no end date for it (or it could not be read). */
  endsAt: string | null;
  over: boolean;
}

/**
 * HU-020: only the works assigned to the signed-in reviewer, oldest in the queue first. Each row
 * says until when it can be reviewed (the end of the fair's Admission stage); after that the
 * backend neither opens nor decides a review, so the buttons are off.
 */
@Component({
  selector: 'app-review-queue-page',
  imports: [DatePipe, RouterLink, ReviewTabs],
  templateUrl: './review-queue-page.html',
  host: { class: 'page-content' },
})
export class ReviewQueuePage {
  private readonly eventsApi = inject(EventsService);

  protected readonly user = inject(AuthService).user;
  protected readonly today = new Date();
  protected readonly statusLabels = WORK_STATUS_LABELS;
  protected readonly statusChips = WORK_STATUS_CHIPS;
  protected readonly queuePositionOf = queuePositionOf;
  protected readonly formatDate = formatStageDate;

  protected readonly works = signal<AssignedWorkDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  /** When the Admission stage of each fair ends, by event id. If it cannot be read the page just does not say. */
  private readonly admissionEnds = signal<Record<string, string | null>>({});

  /** The fairs of the queue whose Admission stage already ended. */
  protected readonly overFairs = computed(() => {
    const seen = new Map<string, { eventId: string; eventName: string; endsAt: string }>();
    for (const work of this.works()) {
      const endsAt = this.admissionEnds()[work.eventId] ?? null;
      if (endsAt && hasPassed(endsAt, Date.now()) && !seen.has(work.eventId)) {
        seen.set(work.eventId, { eventId: work.eventId, eventName: work.eventName, endsAt });
      }
    }
    return [...seen.values()];
  });

  constructor() {
    inject(ReviewsService)
      .assigned()
      .subscribe({
        next: (works) => {
          this.works.set(works);
          this.loading.set(false);
          this.loadAdmissionEnds(works);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.loading.set(false);
        },
      });
  }

  protected admissionOf(work: AssignedWorkDto): Admission {
    const endsAt = this.admissionEnds()[work.eventId] ?? null;
    return { endsAt, over: hasPassed(endsAt, Date.now()) };
  }

  private loadAdmissionEnds(works: readonly AssignedWorkDto[]): void {
    const eventIds = [...new Set(works.map((work) => work.eventId))];
    if (!eventIds.length) {
      return;
    }
    forkJoin(
      eventIds.map((eventId) =>
        this.eventsApi.stages(eventId).pipe(
          map((stages) => [eventId, admissionEnd(stages)] as const),
          catchError(() => of([eventId, null] as const)),
        ),
      ),
    ).subscribe((entries) => this.admissionEnds.set(Object.fromEntries(entries)));
  }
}
