import {
  CertificateKind,
  CertificateTemplateDto,
  SaveCertificateTemplateRequest,
} from '../models/certificate';

/** Limits the backend applies to the text (after trimming it). */
export const TITLE_MAX = 100;
export const BODY_MAX = 1000;
export const SIGNER_MAX = 100;

/** What can go between braces: the backend replaces these when each certificate is drawn. */
export const PLACEHOLDERS = ['nombre', 'feria', 'tipo', 'fecha'] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

export const CERTIFICATE_KINDS: readonly CertificateKind[] = [
  'Attendance',
  'Participation',
  'Recognition',
];

export const CERTIFICATE_KIND_LABELS: Record<CertificateKind, string> = {
  Attendance: 'Asistencia',
  Participation: 'Participación',
  Recognition: 'Reconocimiento',
};

/** What `{tipo}` becomes for each kind. */
export const CERTIFICATE_KIND_WORDS: Record<CertificateKind, string> = {
  Attendance: 'asistencia',
  Participation: 'participación',
  Recognition: 'reconocimiento',
};

/** The four fields of the editor, as typed (an empty signer line means "none"). */
export interface TemplateDraft {
  title: string;
  body: string;
  signerName: string;
  signerRole: string;
}

export function draftFromTemplate(template: CertificateTemplateDto): TemplateDraft {
  return {
    title: template.title,
    body: template.body,
    signerName: template.signerName ?? '',
    signerRole: template.signerRole ?? '',
  };
}

export function sameDraft(a: TemplateDraft, b: TemplateDraft): boolean {
  return (
    a.title === b.title &&
    a.body === b.body &&
    a.signerName === b.signerName &&
    a.signerRole === b.signerRole
  );
}

/** Trimmed, with an empty signer line turned into `null`, as the backend stores it. */
export function toRequest(draft: TemplateDraft): SaveCertificateTemplateRequest {
  return {
    title: draft.title.trim(),
    body: draft.body.trim(),
    signerName: draft.signerName.trim() || null,
    signerRole: draft.signerRole.trim() || null,
  };
}

/** Everything between braces that is not one of the four markers, e.g. `{trabajo}`. */
export function unknownPlaceholders(text: string): string[] {
  const unknown: string[] = [];
  for (const match of text.matchAll(/\{([^{}]*)\}/g)) {
    if (!(PLACEHOLDERS as readonly string[]).includes(match[1])) {
      unknown.push(match[0]);
    }
  }
  return unknown;
}

interface FieldRule {
  key: keyof TemplateDraft;
  /** How the field is named in the messages. */
  label: string;
  max: number;
  required: boolean;
}

/** In the order the backend checks them. */
const FIELDS: readonly FieldRule[] = [
  { key: 'title', label: 'El título del certificado', max: TITLE_MAX, required: true },
  { key: 'body', label: 'El texto del certificado', max: BODY_MAX, required: true },
  { key: 'signerName', label: 'El nombre del firmante', max: SIGNER_MAX, required: false },
  { key: 'signerRole', label: 'El cargo del firmante', max: SIGNER_MAX, required: false },
];

/** What a bad marker looks like to the person, the same text `api-error.ts` gives the backend's message. */
export function unknownPlaceholderMessage(marker: string): string {
  return `El marcador ${marker} no es válido. Usa {nombre}, {feria}, {tipo} o {fecha}.`;
}

/**
 * The first rule the draft breaks, in Spanish and in the backend's order, or `null`. It is the
 * backend's own check, run before sending, so a bad text is explained without a request.
 */
export function templateError(draft: TemplateDraft): string | null {
  for (const field of FIELDS) {
    const text = draft[field.key].trim();
    if (!text) {
      if (field.required) {
        return `${field.label} es obligatorio.`;
      }
      continue;
    }
    if (text.length > field.max) {
      return `${field.label} puede tener hasta ${field.max} caracteres.`;
    }
    const [unknown] = unknownPlaceholders(text);
    if (unknown) {
      return unknownPlaceholderMessage(unknown);
    }
  }
  return null;
}

/** Replaces the known markers; anything else stays as written. */
export function fillPlaceholders(text: string, values: Record<Placeholder, string>): string {
  return text.replace(/\{([^{}]*)\}/g, (marker, name: string) =>
    (PLACEHOLDERS as readonly string[]).includes(name) ? values[name as Placeholder] : marker,
  );
}

/** One certificate as it would be printed. */
export interface CertificatePreview {
  title: string;
  body: string;
  signerName: string | null;
  signerRole: string | null;
}

export function previewCertificate(
  draft: TemplateDraft,
  values: Omit<Record<Placeholder, string>, 'tipo'>,
  kind: CertificateKind,
): CertificatePreview {
  const filled = { ...values, tipo: CERTIFICATE_KIND_WORDS[kind] };
  const request = toRequest(draft);
  return {
    title: fillPlaceholders(request.title, filled),
    body: fillPlaceholders(request.body, filled),
    signerName: request.signerName ? fillPlaceholders(request.signerName, filled) : null,
    signerRole: request.signerRole ? fillPlaceholders(request.signerRole, filled) : null,
  };
}

/** Inserts `marker` over the selection `[start, end)`; returns the new text and where the caret goes. */
export function insertAt(
  text: string,
  marker: string,
  start: number,
  end: number,
): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  return { text: text.slice(0, from) + marker + text.slice(to), caret: from + marker.length };
}
