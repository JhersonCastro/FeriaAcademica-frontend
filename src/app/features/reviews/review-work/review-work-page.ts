import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { isLive } from '../../../core/events/event-rules';
import { EventsService } from '../../../core/events/events.service';
import { admissionEnd, formatStageDate, hasPassed } from '../../../core/events/stage-plan';
import { AssignedWorkDto, ReviewDecision } from '../../../core/models/work';
import {
  ARTIFACT_TYPE_LABELS,
  REVIEW_DECISIONS,
  REVIEW_DECISION_HINTS,
  REVIEW_DECISION_LABELS,
  SEND_BACK_CLOSED_HINT,
  WORK_STATUS_CHIPS,
  WORK_STATUS_LABELS,
  artifactHref,
  artifactName,
  artifactRows,
  decisionError,
  fileSizeLabel,
} from '../../../core/works/work-rules';
import { ReviewsService } from '../../../core/works/works.service';

type ViewState = 'loading' | 'ready' | 'not-found' | 'decided' | 'error';

/**
 * HU-021: the reviewer opens an assigned work and records the decision (approved, sent back for
 * correction or rejected) with feedback for the participant.
 */
@Component({
  selector: 'app-review-work-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './review-work-page.html',
  host: { class: 'page-content' },
})
export class ReviewWorkPage {
  private readonly reviews = inject(ReviewsService);
  private readonly eventsApi = inject(EventsService);
  private readonly workId = inject(ActivatedRoute).snapshot.paramMap.get('workId') ?? '';

  protected readonly user = inject(AuthService).user;
  protected readonly today = new Date();
  protected readonly statusLabels = WORK_STATUS_LABELS;
  protected readonly artifactHref = artifactHref;
  protected readonly artifactName = artifactName;
  protected readonly fileSizeLabel = fileSizeLabel;
  protected readonly statusChips = WORK_STATUS_CHIPS;
  protected readonly artifactLabels = ARTIFACT_TYPE_LABELS;
  protected readonly decisions = REVIEW_DECISIONS;
  protected readonly decisionLabels = REVIEW_DECISION_LABELS;
  protected readonly decisionHints = REVIEW_DECISION_HINTS;
  protected readonly sendBackClosedHint = SEND_BACK_CLOSED_HINT;

  protected readonly state = signal<ViewState>('loading');
  protected readonly work = signal<AssignedWorkDto | null>(null);
  protected readonly artifacts = computed(() => {
    const work = this.work();
    return work ? artifactRows(work.artifacts, work.currentAttempt) : [];
  });
  protected readonly errorMessage = signal<string | null>(null);
  /** An approved work: it can be consulted but there is no decision left to record. */
  protected readonly readOnly = signal(false);
  protected readonly hasFinalVersion = computed(() =>
    (this.work()?.artifacts ?? []).some((artifact) => artifact.isFinal),
  );
  /** Only a published or ongoing fair takes reviews (the backend refuses them otherwise). */
  protected readonly fairLive = computed(() => isLive(this.work()?.eventStatus));
  /** When the fair's Admission stage ends, or `null` if it has no end date or could not be read. */
  protected readonly admissionEndsAt = signal<string | null>(null);
  /** After that moment the backend neither opens a review nor decides it. */
  protected readonly admissionOver = computed(() => hasPassed(this.admissionEndsAt(), Date.now()));
  protected readonly formatDate = formatStageDate;

  protected readonly decision = signal<ReviewDecision | null>(null);
  protected readonly feedback = signal('');
  protected readonly attempted = signal(false);
  protected readonly busy = signal(false);
  protected readonly lastDecision = signal<ReviewDecision | null>(null);

  protected readonly feedbackRequired = computed(() => {
    const decision = this.decision();
    return decision !== null && decision !== 'Approved';
  });
  protected readonly validationError = computed(() =>
    decisionError(this.decision(), this.feedback()),
  );

  constructor() {
    this.load();
  }

  /** "Send back" is off once the reception stage ended: the author could no longer correct it. */
  protected available(option: ReviewDecision): boolean {
    return option !== 'SendBack' || (this.work()?.canSendBack ?? true);
  }

  protected onDecision(event: Event): void {
    this.decision.set((event.target as HTMLInputElement).value as ReviewDecision);
  }

  protected onFeedback(event: Event): void {
    this.feedback.set((event.target as HTMLTextAreaElement).value);
  }

  /** Submitted -> InReview; from here on the author can no longer withdraw the work. */
  protected startReview(): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.reviews.start(this.workId).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }

  protected save(): void {
    this.attempted.set(true);
    const decision = this.decision();
    if (this.validationError() || !decision) {
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);
    const feedback = this.feedback().trim() || null;
    this.reviews.decide(this.workId, decision, feedback).subscribe({
      next: () => {
        this.busy.set(false);
        this.lastDecision.set(decision);
        this.state.set('decided');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorMessage.set(apiErrorMessage(error));
      },
    });
  }

  /**
   * There is no single-work endpoint for reviewers: the work is taken from the assigned list and,
   * when it is not there, from the approved one (then it is read-only).
   */
  private load(): void {
    this.reviews.assigned().subscribe({
      next: (works) => {
        const work = works.find((item) => item.id === this.workId) ?? null;
        if (work) {
          this.readOnly.set(false);
          this.work.set(work);
          this.state.set('ready');
          this.loadAdmission(work.eventId);
        } else {
          this.loadApproved();
        }
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error));
        this.state.set('error');
      },
    });
  }

  /** If the stages cannot be read the page does not say anything and the backend has the last word. */
  private loadAdmission(eventId: string): void {
    this.eventsApi.stages(eventId).subscribe({
      next: (stages) => this.admissionEndsAt.set(admissionEnd(stages)),
      error: () => this.admissionEndsAt.set(null),
    });
  }

  private loadApproved(): void {
    this.reviews.approved().subscribe({
      next: (works) => {
        const work = works.find((item) => item.id === this.workId) ?? null;
        this.readOnly.set(work !== null);
        this.work.set(work);
        this.state.set(work ? 'ready' : 'not-found');
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error));
        this.state.set('error');
      },
    });
  }
}
