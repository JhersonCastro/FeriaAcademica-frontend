import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import {
  Bar,
  OPEN_ANSWERS_PREVIEW,
  attendancePercent,
  openTexts,
  questionKind,
  rankingRow,
  scaleBars,
  yesNoBars,
} from '../../../core/dashboard/dashboard-rules';
import { DashboardService } from '../../../core/dashboard/dashboard.service';
import { formatLongStageDate } from '../../../core/events/stage-plan';
import { EventDashboardDto, QuestionResult } from '../../../core/models/dashboard';

type ViewState = 'loading' | 'ready' | 'error';

/** What the template needs to draw the results of one question. */
interface QuestionCard {
  question: QuestionResult;
  kind: string;
  /** The bars of a scale or yes/no question; empty for a written one. */
  bars: Bar[];
  /** The written answers, all of them. */
  texts: string[];
  /** The ones the card shows before "Mostrar todo". */
  preview: string[];
}

/**
 * HU-063, coordinator: the numbers of a fair at a glance. Turnout and certificates, the ranking of
 * the works (70 % jury + 30 % attendees) and what the attendees answered about the fair. The
 * backend works it out on each request, so "Actualizar cifras" asks again.
 */
@Component({
  selector: 'app-event-dashboard-page',
  imports: [RouterLink],
  templateUrl: './event-dashboard-page.html',
  styleUrl: './event-dashboard-page.css',
  host: { class: 'page-content' },
})
export class EventDashboardPage {
  private readonly dashboard = inject(DashboardService);
  protected readonly eventId = inject(ActivatedRoute).snapshot.paramMap.get('eventId') ?? '';

  protected readonly formatDate = formatLongStageDate;

  protected readonly state = signal<ViewState>('loading');
  protected readonly loadError = signal<string | null>(null);
  protected readonly data = signal<EventDashboardDto | null>(null);
  protected readonly refreshing = signal(false);
  /** Why the last "Actualizar cifras" failed; the figures on screen are still the previous ones. */
  protected readonly refreshError = signal<string | null>(null);

  protected readonly rows = computed(() => (this.data()?.ranking ?? []).map(rankingRow));
  /** Whole percentage of the registered people who attended; `null` when nobody registered. */
  protected readonly attendanceShare = computed(() => {
    const data = this.data();
    return data ? attendancePercent(data.attended, data.registered) : null;
  });

  protected readonly cards = computed<QuestionCard[]>(() =>
    (this.data()?.questions ?? []).map((question) => {
      const texts = openTexts(question);
      return {
        question,
        kind: questionKind(question),
        bars:
          question.type === 'Scale'
            ? scaleBars(question)
            : question.type === 'YesNo'
              ? yesNoBars(question)
              : [],
        texts,
        preview: texts.slice(0, OPEN_ANSWERS_PREVIEW),
      };
    }),
  );

  /** The written question whose answers are open in the modal. */
  protected readonly reading = signal<QuestionCard | null>(null);
  private readonly answersDialog = viewChild<ElementRef<HTMLDialogElement>>('answersDialog');

  constructor() {
    this.load();

    effect(() => {
      const dialog = this.answersDialog()?.nativeElement;
      if (!dialog || typeof dialog.showModal !== 'function') {
        return;
      }
      if (this.reading() && !dialog.open) {
        dialog.showModal();
      } else if (!this.reading() && dialog.open) {
        dialog.close();
      }
    });
  }

  protected refresh(): void {
    this.load();
  }

  protected readAll(card: QuestionCard): void {
    this.reading.set(card);
  }

  protected closeAnswers(): void {
    this.reading.set(null);
  }

  protected responsesText(count: number): string {
    return `${count} ${count === 1 ? 'respuesta' : 'respuestas'}`;
  }

  private load(): void {
    const first = !this.data();
    this.refreshing.set(true);
    this.refreshError.set(null);
    this.dashboard.get(this.eventId).subscribe({
      next: (data) => {
        this.data.set(data);
        this.state.set('ready');
        this.refreshing.set(false);
      },
      error: (error: unknown) => {
        this.refreshing.set(false);
        if (first) {
          this.loadError.set(apiErrorMessage(error));
          this.state.set('error');
        } else {
          this.refreshError.set(apiErrorMessage(error));
        }
      },
    });
  }
}
