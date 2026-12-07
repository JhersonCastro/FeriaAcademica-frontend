import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { ActiveEventStore } from '../../../core/events/active-event.store';
import {
  MAX_SCORE,
  NoScoreReason,
  SCORES,
  ScoreStatus,
  evaluationPhase,
  noScoreReason,
  scoreStatus,
} from '../../../core/jury/jury-rules';
import { JuryService } from '../../../core/jury/jury.service';
import { JuryWorkDto, JuryWorksDto } from '../../../core/models/jury';
import {
  ARTIFACT_TYPE_LABELS,
  ArtifactRow,
  artifactHref,
  artifactName,
  artifactRows,
  fileSizeLabel,
} from '../../../core/works/work-rules';

type ViewState = 'loading' | 'ready' | 'error';

/** What the template needs to draw one work and its score. */
interface WorkCard {
  work: JuryWorkDto;
  artifacts: ArtifactRow[];
  /** `null` when this person can score it. */
  reason: NoScoreReason | null;
  /** The value shown as picked: the unsaved choice, or else the saved score. */
  picked: number | null;
  status: ScoreStatus;
  /** There is a choice to save. */
  dirty: boolean;
}

/**
 * HU-024: the jury member of a fair sees the works the teachers approved and gives each one a score
 * from 1 to 10. Scores can be changed until the Evaluation stage ends; a work the person wrote or
 * reviewed gets none, and outside the evaluation dates the list is read-only.
 */
@Component({
  selector: 'app-jury-works-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './jury-works-page.html',
  styleUrl: './jury-works-page.css',
  host: { class: 'page-content' },
})
export class JuryWorksPage {
  private readonly api = inject(JuryService);
  private readonly activeEvents = inject(ActiveEventStore);

  protected readonly user = inject(AuthService).user;
  protected readonly scores = SCORES;
  protected readonly maxScore = MAX_SCORE;
  protected readonly artifactLabels = ARTIFACT_TYPE_LABELS;
  protected readonly artifactHref = artifactHref;
  protected readonly artifactName = artifactName;
  protected readonly fileSizeLabel = fileSizeLabel;

  protected readonly eventId = signal('');
  protected readonly state = signal<ViewState>('loading');
  protected readonly data = signal<JuryWorksDto | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  /** Choices not saved yet, by work. */
  private readonly drafts = signal<Record<string, number>>({});
  protected readonly savingId = signal<string | null>(null);
  protected readonly savedId = signal<string | null>(null);
  protected readonly workErrors = signal<Record<string, string>>({});

  protected readonly eventName = computed(
    () =>
      this.activeEvents.events().find((event) => event.eventId === this.eventId())?.eventName ??
      'Feria',
  );

  protected readonly phase = computed(() => {
    const data = this.data();
    return data ? evaluationPhase(data) : 'open';
  });

  protected readonly cards = computed<WorkCard[]>(() => {
    const drafts = this.drafts();
    return (this.data()?.works ?? []).map((work) => {
      const draft = drafts[work.workId];
      const attempt = Math.max(0, ...work.artifacts.map((artifact) => artifact.attempt));
      return {
        work,
        artifacts: artifactRows(work.artifacts, attempt),
        reason: noScoreReason(work),
        picked: draft ?? work.myScore,
        status: scoreStatus(work.myScore, draft),
        dirty: draft !== undefined && draft !== work.myScore,
      };
    });
  });

  constructor() {
    inject(ActivatedRoute).paramMap.subscribe((params) => this.load(params.get('eventId') ?? ''));
  }

  protected pick(card: WorkCard, score: number): void {
    const { workId } = card.work;
    this.drafts.update((drafts) => ({ ...drafts, [workId]: score }));
    this.workErrors.update(({ [workId]: _cleared, ...rest }) => rest);
    this.savedId.set(null);
  }

  protected save(card: WorkCard): void {
    const { workId } = card.work;
    const score = card.picked;
    if (score === null || !card.dirty || this.savingId()) {
      return;
    }
    this.savingId.set(workId);
    this.savedId.set(null);
    this.workErrors.update(({ [workId]: _cleared, ...rest }) => rest);
    this.api.score(this.eventId(), workId, score).subscribe({
      next: () => {
        this.data.update((data) =>
          data
            ? {
                ...data,
                works: data.works.map((work) =>
                  work.workId === workId ? { ...work, myScore: score } : work,
                ),
              }
            : data,
        );
        this.drafts.update(({ [workId]: _saved, ...rest }) => rest);
        this.savingId.set(null);
        this.savedId.set(workId);
      },
      error: (error: unknown) => {
        this.savingId.set(null);
        this.workErrors.update((errors) => ({ ...errors, [workId]: apiErrorMessage(error) }));
      },
    });
  }

  private load(eventId: string): void {
    this.eventId.set(eventId);
    this.state.set('loading');
    this.errorMessage.set(null);
    this.drafts.set({});
    this.workErrors.set({});
    this.savedId.set(null);
    this.api.works(eventId).subscribe({
      next: (data) => {
        this.data.set(data);
        this.state.set('ready');
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error));
        this.state.set('error');
      },
    });
  }
}
