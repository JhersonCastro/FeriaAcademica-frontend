import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { apiErrorMessage } from '../../../../core/api/api-error';
import {
  BODY_MAX,
  CERTIFICATE_KINDS,
  CERTIFICATE_KIND_LABELS,
  PLACEHOLDERS,
  Placeholder,
  SIGNER_MAX,
  TITLE_MAX,
  TemplateDraft,
  draftFromTemplate,
  insertAt,
  previewCertificate,
  sameDraft,
  templateError,
  toRequest,
  unknownPlaceholders,
} from '../../../../core/certificates/certificate-template-rules';
import { CertificateTemplateService } from '../../../../core/certificates/certificate-template.service';
import { formatLongDay } from '../../../../core/events/stage-plan';
import { EventsService } from '../../../../core/events/events.service';
import { CertificateKind } from '../../../../core/models/certificate';

type ViewState = 'loading' | 'ready' | 'error';

/** The name the preview uses, since it is only an example. */
const SAMPLE_NAME = 'Laura Valentina Muñoz Pino';

const EMPTY: TemplateDraft = { title: '', body: '', signerName: '', signerRole: '' };

/**
 * HU-062, coordinator: the text of the three kinds of certificate of a fair. One text with four
 * markers (`{nombre}`, `{feria}`, `{tipo}`, `{fecha}`) that the backend fills in for each person;
 * the preview shows how it would read, and a text that breaks a rule is not reflected in it.
 */
@Component({
  selector: 'app-certificate-template-page',
  imports: [RouterLink],
  templateUrl: './certificate-template-page.html',
  styleUrl: './certificate-template-page.css',
  host: { class: 'page-content' },
})
export class CertificateTemplatePage {
  private readonly eventsApi = inject(EventsService);
  private readonly templates = inject(CertificateTemplateService);
  protected readonly eventId = inject(ActivatedRoute).snapshot.paramMap.get('eventId') ?? '';

  protected readonly titleMax = TITLE_MAX;
  protected readonly bodyMax = BODY_MAX;
  protected readonly signerMax = SIGNER_MAX;
  /** The buttons that put `{nombre}`, `{feria}`, `{tipo}` or `{fecha}` into the text. */
  protected readonly markers = PLACEHOLDERS.map((name) => ({ name, label: `{${name}}` }));
  protected readonly kinds = CERTIFICATE_KINDS;
  protected readonly kindLabels = CERTIFICATE_KIND_LABELS;

  private readonly bodyField = viewChild<ElementRef<HTMLTextAreaElement>>('bodyField');

  protected readonly state = signal<ViewState>('loading');
  protected readonly loadError = signal<string | null>(null);
  protected readonly eventName = signal('Feria');
  /** True while the fair has no template of its own (the backend sends its default text). */
  protected readonly isDefault = signal(true);

  protected readonly draft = signal<TemplateDraft>(EMPTY);
  private readonly saved = signal<TemplateDraft>(EMPTY);
  /** The last text that passed the rules: what the preview shows. */
  private readonly previewDraft = signal<TemplateDraft>(EMPTY);

  protected readonly dirty = computed(() => !sameDraft(this.draft(), this.saved()));
  /** The body breaks a rule: too long or with a marker that does not exist. */
  protected readonly bodyInvalid = computed(() => {
    const body = this.draft().body.trim();
    return body.length > BODY_MAX || unknownPlaceholders(body).length > 0;
  });

  protected readonly kind = signal<CertificateKind>('Participation');
  protected readonly preview = computed(() =>
    previewCertificate(
      this.previewDraft(),
      {
        nombre: SAMPLE_NAME,
        feria: this.eventName(),
        fecha: formatLongDay(new Date().toISOString()),
      },
      this.kind(),
    ),
  );

  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    forkJoin({
      events: this.eventsApi.list(),
      template: this.templates.get(this.eventId),
    }).subscribe({
      next: ({ events, template }) => {
        this.eventName.set(events.find((event) => event.id === this.eventId)?.name ?? 'Feria');
        const draft = draftFromTemplate(template);
        this.isDefault.set(template.isDefault);
        this.draft.set(draft);
        this.saved.set(draft);
        this.previewDraft.set(draft);
        this.state.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.state.set('error');
      },
    });
  }

  protected onField(field: keyof TemplateDraft, event: Event): void {
    this.setField(field, (event.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  /** Puts `{name}` where the caret is in the text (replacing what is selected). */
  protected insertMarker(name: Placeholder): void {
    const field = this.bodyField()?.nativeElement;
    const body = this.draft().body;
    const start = field?.selectionStart ?? body.length;
    const end = field?.selectionEnd ?? start;
    const { text, caret } = insertAt(body, `{${name}}`, start, end);
    this.setField('body', text);
    if (field) {
      field.value = text;
      field.setSelectionRange(caret, caret);
      field.focus();
    }
  }

  protected save(): void {
    this.notice.set(null);
    const problem = templateError(this.draft());
    if (problem) {
      this.saveError.set(problem);
      return;
    }
    const request = toRequest(this.draft());
    this.saving.set(true);
    this.saveError.set(null);
    this.templates.save(this.eventId, request).subscribe({
      next: () => {
        const stored = draftFromTemplate({ ...request, isDefault: false });
        this.draft.set(stored);
        this.saved.set(stored);
        this.previewDraft.set(stored);
        this.isDefault.set(false);
        this.saving.set(false);
        this.notice.set(
          'Plantilla guardada. Los certificados que se descarguen desde ahora usan este texto.',
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(apiErrorMessage(error));
      },
    });
  }

  protected discard(): void {
    this.draft.set(this.saved());
    this.previewDraft.set(this.saved());
    this.saveError.set(null);
    this.notice.set(null);
  }

  private setField(field: keyof TemplateDraft, value: string): void {
    const next = { ...this.draft(), [field]: value };
    this.draft.set(next);
    this.saveError.set(null);
    this.notice.set(null);
    if (!templateError(next)) {
      this.previewDraft.set(next);
    }
  }
}
