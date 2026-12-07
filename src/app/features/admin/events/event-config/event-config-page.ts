import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../../../core/api/api-error';
import {
  EVENT_STATUS_CHIPS,
  MAX_CANCELLATION_REASON,
  canArchive,
  canCancel,
  canClose,
  canPublish,
  canScheduleStages,
  cancellationReasonError,
} from '../../../../core/events/event-rules';
import { seatsLabel } from '../../../../core/events/event-seats';
import {
  EventStageDto,
  EventSummary,
  EventsService,
  StageSchedule,
  StageStatus,
  StageType,
} from '../../../../core/events/events.service';
import {
  STAGE_TIME_ZONE_LABEL,
  StageDraft,
  brokenStages,
  draftFromStage,
  draftRange,
  emptyDraft,
  formatDuration,
  formatStageDate,
  isRequiredStage,
  missingRequiredStages,
  ruleBreakText,
  ruleBreaks,
  sortStages,
  stageStatusAt,
  timelineConflicts,
  validateDraft,
} from '../../../../core/events/stage-plan';
import {
  STAGE_DESCRIPTIONS,
  STAGE_LABELS,
  STAGE_TYPES,
  eventStatusLabel,
} from '../../../../core/models/labels';

type EventAction = 'publish' | 'close' | 'cancel' | 'archive';
type DraftField = keyof StageDraft;

/** How a stage is told apart in the timeline: its state in its own schedule, or a conflict. */
type StageKind = StageStatus | 'Conflict';

const STAGE_KINDS: Record<StageKind, { label: string; chip: string; node: string }> = {
  Closed: { label: 'Finalizada', chip: 'chip--neutral', node: 'node--done' },
  Open: { label: 'En curso', chip: 'chip--navy', node: 'node--open' },
  Scheduled: { label: 'Pendiente', chip: 'chip--info', node: 'node--pending' },
  Conflict: { label: 'Con conflicto', chip: 'chip--danger', node: 'node--conflict' },
};

/** Time for the smooth scroll down to the list before the missing stages blink. */
const BLINK_DELAY_MS = 400;
/** Two blinks of 0.6 s (`missing-blink` in the CSS) and a little margin. */
const BLINK_MS = 1300;

const ACTION_NOTICES: Record<EventAction, string> = {
  publish:
    'La feria quedó publicada. Acepta inscripciones si tiene la etapa «Inscripciones», hasta que esa etapa termine.',
  close:
    'La feria quedó cerrada: se habilitan los certificados y se detienen las inscripciones y la evaluación.',
  cancel: 'La feria quedó cancelada.',
  archive: 'La feria quedó archivada.',
};

/** What the confirmation of each action says. */
const ACTION_CONFIRMATIONS: Record<EventAction, { title: string; text: string; button: string }> = {
  publish: {
    title: '¿Publicar esta feria?',
    text: 'Quedará abierta a inscripciones y asistencia.',
    button: 'Sí, publicar',
  },
  close: {
    title: '¿Cerrar esta feria?',
    text: 'Esta acción no se puede deshacer: se detienen las inscripciones, se habilitan los certificados y termina la evaluación: asistentes y jurado ya no podrán calificar, aunque la etapa de evaluación tenga fechas pendientes.',
    button: 'Sí, cerrar',
  },
  cancel: {
    title: '¿Cancelar esta feria?',
    text: 'Esta acción no se puede deshacer: la feria deja de recibir inscripciones, trabajos y revisiones.',
    button: 'Sí, cancelar feria',
  },
  archive: {
    title: '¿Archivar esta feria?',
    text: 'Quedará archivada: se sigue pudiendo consultar, pero ya no admite cambios.',
    button: 'Sí, archivar',
  },
};

/**
 * Coordinator: publish, close, cancel or archive a fair, set its seats and plan the timeline of its
 * stages. A stage is saved on its own, or several together when one cannot move without the others
 * (for example, Reception with Nomination and Admission, which must start the same day).
 */
@Component({
  selector: 'app-event-config-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './event-config-page.html',
  styleUrl: './event-config-page.css',
  host: { class: 'page-content' },
})
export class EventConfigPage {
  private readonly events = inject(EventsService);
  private readonly eventId = inject(ActivatedRoute).snapshot.paramMap.get('eventId') ?? '';
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly stageLabels = STAGE_LABELS;
  protected readonly stageDescriptions = STAGE_DESCRIPTIONS;
  protected readonly stageTypes = STAGE_TYPES;
  protected readonly timeZone = STAGE_TIME_ZONE_LABEL;
  protected readonly statusChips = EVENT_STATUS_CHIPS;
  protected readonly statusLabel = eventStatusLabel;
  protected readonly seats = seatsLabel;
  protected readonly formatDate = formatStageDate;
  protected readonly required = isRequiredStage;
  protected readonly confirmations = ACTION_CONFIRMATIONS;
  protected readonly maxReason = MAX_CANCELLATION_REASON;

  protected readonly event = signal<EventSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  private readonly status = computed(() => this.event()?.status ?? 'Closed');
  protected readonly publishable = computed(() => canPublish(this.status()));
  protected readonly closable = computed(() => canClose(this.status()));
  protected readonly cancellable = computed(() => canCancel(this.status()));
  protected readonly archivable = computed(() => canArchive(this.status()));
  protected readonly schedulable = computed(() => canScheduleStages(this.status()));

  // Publish / close / cancel / archive.
  protected readonly confirming = signal<EventAction | null>(null);
  protected readonly acting = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** The reason typed to cancel the fair, and whether its error should show yet. */
  protected readonly cancelReason = signal('');
  protected readonly cancelAttempted = signal(false);
  protected readonly cancelReasonError = computed(() =>
    cancellationReasonError(this.cancelReason()),
  );
  /** Required stages blinking in the list because publishing was tried without them. */
  protected readonly blinking = signal<ReadonlySet<StageType>>(new Set());
  /** The same, told to screen readers (the blink is only visual). */
  protected readonly publishBlocked = signal('');
  private blinkTimers: ReturnType<typeof setTimeout>[] = [];

  // Seats.
  protected readonly capacityForm = this.fb.group({
    capacity: this.fb.control<number | null>(null, [Validators.min(1)]),
  });
  protected readonly capacitySaving = signal(false);
  protected readonly capacityError = signal<string | null>(null);
  protected readonly capacitySaved = signal(false);

  // Stages (HU-006): the saved timeline and the stage being configured.
  protected readonly savedStages = signal<EventStageDto[]>([]);
  protected readonly stagesLoading = signal(true);
  protected readonly stagesLoadError = signal<string | null>(null);
  protected readonly selected = signal<StageType | null>(null);
  protected readonly draft = signal<StageDraft>(emptyDraft());
  protected readonly stageSaving = signal(false);
  protected readonly stageError = signal<string | null>(null);
  protected readonly stageNotice = signal<string | null>(null);
  /**
   * Changes kept to be saved together (`PUT /api/events/{id}/stages`). While there are any, what
   * is typed in the form goes here instead of being saved on its own.
   */
  protected readonly pending = signal<ReadonlyMap<StageType, StageSchedule>>(new Map());
  protected readonly editingTogether = computed(() => this.pending().size > 0);

  /** The current instant, to tell which stages are running; it moves forward every minute. */
  private readonly now = signal(Date.now());

  private readonly savedByType = computed(
    () => new Map(this.savedStages().map((stage) => [stage.type, stage])),
  );
  /** The timeline as it would be with the pending changes: what is shown and checked. */
  private readonly plannedStages = computed(() => {
    const pending = this.pending();
    const kept = this.savedStages().map((stage) => {
      const change = pending.get(stage.type);
      return change ? { ...stage, ...change } : stage;
    });
    const added = [...pending]
      .filter(([type]) => !this.savedByType().has(type))
      .map(([type, change]): EventStageDto => ({ type, status: 'Scheduled', ...change }));
    return [...kept, ...added];
  });
  private readonly plannedByType = computed(
    () => new Map(this.plannedStages().map((stage) => [stage.type, stage])),
  );
  /** The saved stage being configured, `null` when it is not in the timeline yet. */
  protected readonly selectedSaved = computed(() => {
    const type = this.selected();
    return type ? (this.savedByType().get(type) ?? null) : null;
  });
  /** The broken rules of the timeline, counting the dates typed in the form for a saved stage. */
  private readonly breaks = computed(() =>
    timelineConflicts(this.plannedStages(), this.selected(), this.draft()),
  );
  /** The stages involved in a broken rule. */
  private readonly conflicts = computed(() => brokenStages(this.breaks()));
  protected readonly timeline = computed(() =>
    sortStages(this.plannedStages()).map((stage, index) => ({
      stage,
      order: index + 1,
      conflict: this.conflicts().has(stage.type),
      unsaved: this.pending().has(stage.type),
      kind: this.kindOf(stage.type, stage),
    })),
  );
  /** What is shown under the timeline for each broken rule. */
  protected readonly conflictList = computed(() => this.breaks().map(ruleBreakText));
  /** The pending changes, named, for the bar that saves them. */
  protected readonly pendingNames = computed(() =>
    [...this.pending().keys()].map((type) => `«${STAGE_LABELS[type]}»`).join(', '),
  );
  /** Rules the pending changes would break: the backend checks the same ones, so they block saving. */
  protected readonly pendingBroken = computed(() => {
    const pending = this.pending();
    return ruleBreaks(this.plannedStages()).some(
      (broken) => pending.has(broken.rule.stage) || pending.has(broken.rule.other),
    );
  });
  /**
   * The required stages still missing, which keep the fair from being published. Empty while the
   * stages load or if they cannot be read: then the backend has the last word.
   */
  private readonly missingRequired = computed(() =>
    this.stagesLoading() || this.stagesLoadError() ? [] : missingRequiredStages(this.savedStages()),
  );
  protected readonly validation = computed(() => {
    const type = this.selected();
    return type ? validateDraft(type, this.draft(), this.plannedStages()) : null;
  });
  protected readonly hasIssues = computed(() => {
    const check = this.validation();
    return !!check && Object.keys(check.issues).length > 0;
  });
  /** Complete and ending after it starts: it can join the changes saved together. */
  protected readonly rangeReady = computed(() => {
    const range = draftRange(this.draft());
    return !!range && new Date(range.endDate) > new Date(range.startDate);
  });
  protected readonly duration = computed(() => {
    const range = draftRange(this.draft());
    return range ? formatDuration(range.startDate, range.endDate) : null;
  });
  /** The dates of the stage as they are saved, to say what stays in force while the form has errors. */
  protected readonly savedSummary = computed(() => {
    const saved = this.selectedSaved();
    return saved?.startDate && saved.endDate
      ? `${formatStageDate(saved.startDate, false)} → ${formatStageDate(saved.endDate, false)}`
      : null;
  });

  constructor() {
    this.load();
    this.loadStages();
    // Stage states depend on the clock, so they are refreshed while the page stays open.
    const tick = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      this.blinkTimers.forEach(clearTimeout);
    });
  }

  /**
   * Publishing asks for confirmation only when every required stage is in the timeline with dates.
   * Otherwise the page goes down to the list of stages and the missing ones blink twice there.
   */
  protected askPublish(): void {
    const missing = this.missingRequired();
    if (!missing.length) {
      this.publishBlocked.set('');
      this.ask('publish');
      return;
    }
    this.publishBlocked.set(
      `Para publicar faltan las etapas obligatorias: ${missing.map((type) => STAGE_LABELS[type]).join(', ')}.`,
    );
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    document
      .getElementById('available-stages')
      ?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'center' });

    // Off first, so pressing again restarts the blink; on once the scroll has (about) ended.
    this.blinkTimers.forEach(clearTimeout);
    this.blinking.set(new Set());
    this.blinkTimers = [
      setTimeout(() => this.blinking.set(new Set(missing)), still ? 0 : BLINK_DELAY_MS),
      setTimeout(() => this.blinking.set(new Set()), (still ? 0 : BLINK_DELAY_MS) + BLINK_MS),
    ];
  }

  /** Opens the confirmation of an action (cancelling starts with an empty reason). */
  protected ask(action: EventAction): void {
    this.cancelReason.set('');
    this.cancelAttempted.set(false);
    this.confirming.set(action);
  }

  protected onCancelReason(event: Event): void {
    this.cancelReason.set((event.target as HTMLTextAreaElement).value);
  }

  /** Whether the stage is in the timeline (saved, or about to be with the pending changes). */
  protected added(type: StageType): boolean {
    return this.plannedByType().has(type);
  }

  /** The way a stage of the timeline is drawn: its state right now, or a conflict. */
  protected kindOf(type: StageType, stage: EventStageDto) {
    return STAGE_KINDS[this.conflicts().has(type) ? 'Conflict' : stageStatusAt(stage, this.now())];
  }

  /** Opens a stage of the list in the form on the right, with its dates (pending or saved). */
  protected select(type: StageType): void {
    this.selected.set(type);
    this.draft.set(draftFromStage(this.plannedByType().get(type) ?? null));
    this.stageError.set(null);
    this.stageNotice.set(null);
  }

  protected setDraft(field: DraftField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.stageNotice.set(null);
    this.draft.update((draft) => ({ ...draft, [field]: value }));
    if (this.editingTogether()) {
      this.keepDraft();
    }
  }

  /** Starts saving several stages together, beginning with the one in the form. */
  protected editTogether(): void {
    this.keepDraft();
  }

  /** Takes the stage in the form out of the changes saved together: it goes back to its saved dates. */
  protected dropFromPending(): void {
    const type = this.selected();
    if (!type) {
      return;
    }
    this.pending.update((pending) => without(pending, type));
    this.draft.set(draftFromStage(this.savedByType().get(type) ?? null));
  }

  protected discardPending(): void {
    this.pending.set(new Map());
    const type = this.selected();
    this.draft.set(draftFromStage(type ? (this.savedByType().get(type) ?? null) : null));
    this.stageError.set(null);
  }

  /** Saves the pending changes in one request; the backend checks the rules once all apply. */
  protected savePending(): void {
    const pending = this.pending();
    if (!pending.size || this.pendingBroken()) {
      return;
    }
    const stages = [...pending].map(([type, range]) => ({ type, ...range }));
    this.stageSaving.set(true);
    this.stageError.set(null);
    this.stageNotice.set(null);
    this.events.scheduleStages(this.eventId, stages).subscribe({
      next: () => {
        this.stageSaving.set(false);
        this.pending.set(new Map());
        this.stageNotice.set(
          stages.length === 1
            ? `Se guardó ${this.pendingLabel(stages[0].type)}.`
            : `Se guardaron ${stages.length} etapas juntas.`,
        );
        this.loadStages();
        this.load();
      },
      error: (error: unknown) => {
        this.stageSaving.set(false);
        this.stageError.set(apiErrorMessage(error));
      },
    });
  }

  /** Saves the stage being configured: it goes into the timeline, or its dates change. */
  protected saveStage(): void {
    const type = this.selected();
    const range = draftRange(this.draft());
    if (!type || !range || !this.validation()?.valid) {
      return;
    }
    this.stageSaving.set(true);
    this.stageError.set(null);
    this.stageNotice.set(null);
    this.events.scheduleStage(this.eventId, type, range).subscribe({
      next: () => {
        this.stageSaving.set(false);
        this.stageNotice.set(`«${STAGE_LABELS[type]}» quedó en la línea de tiempo.`);
        this.loadStages();
        this.load();
      },
      error: (error: unknown) => {
        this.stageSaving.set(false);
        this.stageError.set(apiErrorMessage(error));
      },
    });
  }

  /** Takes the stage being configured out of the timeline (it keeps no dates). */
  protected removeStage(): void {
    const type = this.selected();
    if (!type || !this.selectedSaved()) {
      return;
    }
    this.stageSaving.set(true);
    this.stageError.set(null);
    this.stageNotice.set(null);
    this.events.removeStage(this.eventId, type).subscribe({
      next: () => {
        this.stageSaving.set(false);
        this.draft.set(emptyDraft());
        this.stageNotice.set(`«${STAGE_LABELS[type]}» salió de la línea de tiempo.`);
        this.loadStages();
        this.load();
      },
      error: (error: unknown) => {
        this.stageSaving.set(false);
        this.stageError.set(apiErrorMessage(error));
      },
    });
  }

  protected runAction(): void {
    const action = this.confirming();
    if (!action) {
      return;
    }
    if (action === 'cancel') {
      this.cancelAttempted.set(true);
      if (this.cancelReasonError()) {
        return;
      }
    }
    this.acting.set(true);
    this.actionError.set(null);
    this.request(action).subscribe({
      next: () => {
        this.acting.set(false);
        this.confirming.set(null);
        this.notice.set(ACTION_NOTICES[action]);
        this.load();
      },
      error: (error: unknown) => {
        this.acting.set(false);
        this.confirming.set(null);
        this.actionError.set(apiErrorMessage(error));
      },
    });
  }

  protected saveCapacity(): void {
    if (this.capacityForm.invalid) {
      this.capacityForm.markAllAsTouched();
      return;
    }
    this.capacitySaving.set(true);
    this.capacityError.set(null);
    this.capacitySaved.set(false);
    const { capacity } = this.capacityForm.getRawValue();
    this.events.setCapacity(this.eventId, capacity).subscribe({
      next: () => {
        this.capacitySaving.set(false);
        this.capacitySaved.set(true);
        this.load();
      },
      error: (error: unknown) => {
        this.capacitySaving.set(false);
        this.capacityError.set(apiErrorMessage(error));
      },
    });
  }

  private request(action: EventAction): Observable<void> {
    switch (action) {
      case 'publish':
        return this.events.publish(this.eventId);
      case 'close':
        return this.events.close(this.eventId);
      case 'cancel':
        return this.events.cancel(this.eventId, this.cancelReason().trim());
      case 'archive':
        return this.events.archive(this.eventId);
    }
  }

  /**
   * Puts the dates of the form among the changes saved together, once they make a range; a stage
   * back on its saved dates leaves the changes.
   */
  private keepDraft(): void {
    const type = this.selected();
    const range = draftRange(this.draft());
    if (!type || !range || new Date(range.endDate) <= new Date(range.startDate)) {
      return;
    }
    const saved = this.savedByType().get(type);
    const unchanged =
      !!saved?.startDate &&
      !!saved.endDate &&
      new Date(saved.startDate).getTime() === new Date(range.startDate).getTime() &&
      new Date(saved.endDate).getTime() === new Date(range.endDate).getTime();
    this.pending.update((pending) =>
      unchanged && pending.size > 1 ? without(pending, type) : new Map(pending).set(type, range),
    );
  }

  private pendingLabel(type: StageType): string {
    return `«${STAGE_LABELS[type]}»`;
  }

  /**
   * The stages saved in the backend. The first time, the one in progress opens in the form; after
   * saving or removing one, the form shows what the backend has now and keeps its notice.
   */
  private loadStages(): void {
    this.events.stages(this.eventId).subscribe({
      next: (stages) => {
        this.savedStages.set(stages);
        this.stagesLoadError.set(null);
        this.stagesLoading.set(false);
        const current = this.selected();
        if (current) {
          this.draft.set(draftFromStage(this.plannedByType().get(current) ?? null));
        } else {
          const open = stages.find((stage) => stageStatusAt(stage, this.now()) === 'Open');
          if (open) {
            this.select(open.type);
          }
        }
      },
      error: (error: unknown) => {
        this.stagesLoadError.set(apiErrorMessage(error));
        this.stagesLoading.set(false);
      },
    });
  }

  private load(): void {
    this.events.list().subscribe({
      next: (events) => {
        const event = events.find((item) => item.id === this.eventId) ?? null;
        this.event.set(event);
        this.loadError.set(event ? null : 'No encontramos la feria.');
        if (event) {
          this.capacityForm.setValue({ capacity: event.capacity });
        }
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }
}

function without<K, V>(map: ReadonlyMap<K, V>, key: K): Map<K, V> {
  const copy = new Map(map);
  copy.delete(key);
  return copy;
}
