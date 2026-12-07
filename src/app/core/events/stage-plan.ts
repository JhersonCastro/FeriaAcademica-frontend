import { STAGE_LABELS, STAGE_TYPES } from '../models/labels';
import { EventStageDto, StageStatus, StageType } from './events.service';

/**
 * HU-006: the timeline of a fair. The coordinator picks a stage from the visible list, gives it a
 * start and an end (date and time) and saves it; the timeline shows the saved stages in date order.
 *
 * Dates are shown and typed in Colombia's time zone (UTC−5, no daylight saving time) whatever the
 * zone of the browser, because that is the zone the screen announces.
 */
export const STAGE_TIME_ZONE_LABEL = 'America/Bogotá · UTC−5';

const UTC_OFFSET = '-05:00';
const OFFSET_MS = 5 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** The values of the `date` and `time` inputs of a stage (`''` when empty). */
export interface StageDraft {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}

export function emptyDraft(): StageDraft {
  return { startDate: '', startTime: '', endDate: '', endTime: '' };
}

/** Date (`2026-11-20`) and time (`08:00`) of an ISO instant, in Colombia's time zone. */
export function isoToZone(iso: string): { date: string; time: string } {
  const shifted = new Date(new Date(iso).getTime() - OFFSET_MS).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

/** The ISO instant of a date and a time typed in Colombia's time zone, or `null` if either is missing or invalid. */
export function zoneToIso(date: string, time: string): string | null {
  if (!date || !time) {
    return null;
  }
  const instant = new Date(`${date}T${time.slice(0, 5)}:00${UTC_OFFSET}`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/** What the inputs show for a saved stage; empty when the stage has no dates (or there is no stage). */
export function draftFromStage(
  stage: Pick<EventStageDto, 'startDate' | 'endDate'> | null,
): StageDraft {
  if (!stage?.startDate || !stage.endDate) {
    return emptyDraft();
  }
  const start = isoToZone(stage.startDate);
  const end = isoToZone(stage.endDate);
  return { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
}

/** The start and the end of a draft as ISO instants, or `null` while either is incomplete. */
export function draftRange(draft: StageDraft): { startDate: string; endDate: string } | null {
  const startDate = zoneToIso(draft.startDate, draft.startTime);
  const endDate = zoneToIso(draft.endDate, draft.endTime);
  return startDate && endDate ? { startDate, endDate } : null;
}

function clock(iso: string): string {
  const { time } = isoToZone(iso);
  const hours = Number(time.slice(0, 2));
  return `${hours % 12 || 12}:${time.slice(3, 5)} ${hours < 12 ? 'a. m.' : 'p. m.'}`;
}

/** `1 oct 2026 · 8:00 a. m.` (without the year when `withYear` is false). */
export function formatStageDate(iso: string, withYear = true): string {
  const [year, month, day] = isoToZone(iso).date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}${withYear ? ` ${year}` : ''} · ${clock(iso)}`;
}

const LONG_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** `12 de diciembre de 2026`, the day in Colombia's time zone. */
export function formatLongDay(iso: string): string {
  const [year, month, day] = isoToZone(iso).date.split('-').map(Number);
  return `${day} de ${LONG_MONTHS[month - 1]} de ${year}`;
}

/** `12 de diciembre de 2026, 10:16 a. m.` in Colombia's time zone. */
export function formatLongStageDate(iso: string): string {
  return `${formatLongDay(iso)}, ${clock(iso)}`;
}

/** `7 dic 2026, 10:16`: day and 24-hour clock in Colombia's time zone, for lists with many rows. */
export function formatStageDateTime24(iso: string): string {
  const { date, time } = isoToZone(iso);
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}, ${time}`;
}

/** `20/11/2026 · 11:59 p. m.` */
export function formatStageDateNumeric(iso: string): string {
  const [year, month, day] = isoToZone(iso).date.split('-');
  return `${day}/${month}/${year} · ${clock(iso)}`;
}

/** `19 días y 15 h 59 min` for the time between two instants (`null` if it is not positive). */
export function formatDuration(startIso: string, endIso: string): string | null {
  const minutes = Math.round(
    (new Date(endIso).getTime() - new Date(startIso).getTime()) / MINUTE_MS,
  );
  if (!(minutes > 0)) {
    return null;
  }
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  const clockPart = [hours ? `${hours} h` : '', rest ? `${rest} min` : '']
    .filter(Boolean)
    .join(' ');
  const dayPart = days ? `${days} ${days === 1 ? 'día' : 'días'}` : '';
  return dayPart && clockPart ? `${dayPart} y ${clockPart}` : dayPart || clockPart;
}

/** The saved stages in the order they happen: by start date, the ones without dates last. */
export function sortStages(stages: readonly EventStageDto[]): EventStageDto[] {
  const time = (stage: EventStageDto) =>
    stage.startDate ? new Date(stage.startDate).getTime() : Number.POSITIVE_INFINITY;
  return [...stages].sort(
    (a, b) => time(a) - time(b) || STAGE_TYPES.indexOf(a.type) - STAGE_TYPES.indexOf(b.type),
  );
}

/**
 * Where a stage is right now. The backend only ever sends `Scheduled`, so the state comes from the
 * dates: before the start it is pending, between start and end it is open, after the end it is
 * closed. A stage without dates stays as the backend says. When the backend starts sending `Open`
 * or `Closed` itself, that wins.
 */
export function stageStatusAt(
  stage: Pick<EventStageDto, 'status' | 'startDate' | 'endDate'>,
  now: number,
): StageStatus {
  if (stage.status !== 'Scheduled' || !stage.startDate || !stage.endDate) {
    return stage.status;
  }
  if (now >= new Date(stage.endDate).getTime()) {
    return 'Closed';
  }
  return now >= new Date(stage.startDate).getTime() ? 'Open' : 'Scheduled';
}

/** What the list of fairs says about the stage a fair is in. */
export interface CurrentStage {
  /** `current` is running now, `next` has not started, `finished` means every stage already ended. */
  kind: 'current' | 'next' | 'finished';
  /** The stage itself; `null` when `finished`. */
  type: StageType | null;
}

/**
 * The stage a fair is in at `now`: the one running (the latest started when they overlap), else the
 * next one to start, else `finished` when all ended. `null` while the timeline has no dated stages.
 */
export function currentStage(stages: readonly EventStageDto[], now: number): CurrentStage | null {
  const dated = sortStages(stages).filter((stage) => stage.startDate && stage.endDate);
  if (!dated.length) {
    return null;
  }
  const status = (stage: EventStageDto) => stageStatusAt(stage, now);
  const running = dated.filter((stage) => status(stage) === 'Open');
  if (running.length) {
    return { kind: 'current', type: running[running.length - 1].type };
  }
  const upcoming = dated.find((stage) => status(stage) === 'Scheduled');
  return upcoming ? { kind: 'next', type: upcoming.type } : { kind: 'finished', type: null };
}

/**
 * When the Admission stage ends, or `null` when it has no end date: from then on the teachers can
 * neither open a review nor decide it (`AcademicEvent.EnsureAcceptsReviews`); the coordinator can
 * extend the stage. A disabled stage does not count.
 */
export function admissionEnd(
  stages: readonly (Pick<EventStageDto, 'type' | 'endDate'> & { status?: string })[],
): string | null {
  const stage = stages.find((item) => item.type === 'Admission' && item.status !== 'Disabled');
  return stage?.endDate ?? null;
}

/** True once the instant `iso` has been reached (it is not "over" at `iso` itself minus a moment). */
export function hasPassed(iso: string | null, now: number): boolean {
  return iso !== null && now >= new Date(iso).getTime();
}

/** Why attendees cannot register now: a title for the notice and the explanation under it. */
export interface RegistrationBlock {
  title: string;
  text: string;
}

/**
 * Why attendees cannot register for the fair now, or `null` when they can: the fair must have the
 * (optional) Registration stage and be inside it, from its start until its end
 * (`AcademicEvent.EnsureRegistrationOpen`). A stage without dates sets no limit.
 */
export function registrationBlock(
  stages: readonly Pick<EventStageDto, 'type' | 'startDate' | 'endDate'>[],
  now: number,
): RegistrationBlock | null {
  const stage = stages.find((item) => item.type === 'Registration');
  if (!stage) {
    return {
      title: 'Inscripciones cerradas',
      text: 'Esta feria no tiene la etapa «Inscripciones», así que no admite inscripciones de asistentes.',
    };
  }
  // No final period in the dates below: they already end with the one of "a. m." or "p. m.".
  if (stage.startDate && now < new Date(stage.startDate).getTime()) {
    return {
      title: 'Las inscripciones aún no abren',
      text: `Podrás inscribirte desde el ${formatStageDate(stage.startDate)}`,
    };
  }
  if (stage.endDate && now >= new Date(stage.endDate).getTime()) {
    return {
      title: 'Inscripciones cerradas',
      text: `Las inscripciones de esta feria cerraron el ${formatStageDate(stage.endDate)}`,
    };
  }
  return null;
}

/** The stages a fair can do without (`EventStage.IsRequired`); the rest are its minimum. */
const OPTIONAL_STAGES: readonly StageType[] = ['Call', 'Nomination', 'Registration'];

export function isRequiredStage(type: StageType): boolean {
  return !OPTIONAL_STAGES.includes(type);
}

/**
 * The required stages that are not in the timeline with both dates yet, in their natural order.
 * The backend does not ask for them to publish a fair, but without them the fair is incomplete
 * (for example, without Reception there is no submission deadline).
 */
export function missingRequiredStages(
  stages: readonly Pick<EventStageDto, 'type' | 'startDate' | 'endDate'>[],
): StageType[] {
  return STAGE_TYPES.filter(
    (type) =>
      isRequiredStage(type) &&
      !stages.some((stage) => stage.type === type && stage.startDate && stage.endDate),
  );
}

type Edge = 'start' | 'end';

/** How a date of a stage must relate to a date of another stage. */
type Relation = 'notBefore' | 'notAfter' | 'after' | 'before' | 'sameDay';

/** A rule between two stages of the timeline: `stage`'s `edge` must be `relation` `other`'s `otherEdge`. */
export interface TimelineRule {
  stage: StageType;
  edge: Edge;
  relation: Relation;
  other: StageType;
  otherEdge: Edge;
  /** Why the rule exists, when it is not obvious. */
  reason?: string;
}

/**
 * The rules the backend checks every time a stage is scheduled, edited or removed
 * (`AcademicEvent.EnsureValidTimeline`). Stages may overlap; a rule applies only when both of its
 * stages are in the timeline with dates, so the optional stages never block anything.
 */
export const TIMELINE_RULES: readonly TimelineRule[] = [
  {
    stage: 'Call',
    edge: 'start',
    relation: 'notBefore',
    other: 'Configuration',
    otherEdge: 'start',
  },
  { stage: 'Call', edge: 'end', relation: 'notAfter', other: 'Admission', otherEdge: 'end' },
  {
    stage: 'Nomination',
    edge: 'start',
    relation: 'sameDay',
    other: 'Reception',
    otherEdge: 'start',
  },
  { stage: 'Nomination', edge: 'end', relation: 'notAfter', other: 'Reception', otherEdge: 'end' },
  {
    stage: 'Admission',
    edge: 'start',
    relation: 'sameDay',
    other: 'Reception',
    otherEdge: 'start',
  },
  {
    stage: 'Admission',
    edge: 'end',
    relation: 'after',
    other: 'Reception',
    otherEdge: 'end',
    reason: 'para que los revisores alcancen a leer los trabajos de última hora',
  },
  { stage: 'Admission', edge: 'end', relation: 'notAfter', other: 'Event', otherEdge: 'start' },
  { stage: 'Registration', edge: 'start', relation: 'before', other: 'Event', otherEdge: 'start' },
  { stage: 'Registration', edge: 'end', relation: 'notAfter', other: 'Event', otherEdge: 'end' },
  { stage: 'Evaluation', edge: 'start', relation: 'sameDay', other: 'Event', otherEdge: 'start' },
  { stage: 'Evaluation', edge: 'end', relation: 'notAfter', other: 'Event', otherEdge: 'end' },
  { stage: 'Results', edge: 'start', relation: 'notBefore', other: 'Evaluation', otherEdge: 'end' },
  {
    stage: 'Publication',
    edge: 'start',
    relation: 'notBefore',
    other: 'Results',
    otherEdge: 'end',
  },
];

/** A rule of the timeline that the dates break, with the two dates it compares. */
export interface RuleBreak {
  rule: TimelineRule;
  /** The date of `rule.stage` at `rule.edge`. */
  date: string;
  /** The date of `rule.other` at `rule.otherEdge`. */
  otherDate: string;
}

type Dated = Pick<EventStageDto, 'type' | 'startDate' | 'endDate'>;

/** The day of an instant in Colombia, the one the person sees; the backend compares the same. */
function zoneDay(iso: string): string {
  return isoToZone(iso).date;
}

function holds(relation: Relation, date: string, other: string): boolean {
  const a = new Date(date).getTime();
  const b = new Date(other).getTime();
  switch (relation) {
    case 'notBefore':
      return a >= b;
    case 'notAfter':
      return a <= b;
    case 'after':
      return a > b;
    case 'before':
      return a < b;
    case 'sameDay':
      return zoneDay(date) === zoneDay(other);
  }
}

/** Every rule of the timeline that the dated stages break. */
export function ruleBreaks(stages: readonly Dated[]): RuleBreak[] {
  const dateOf = (type: StageType, edge: Edge): string | null => {
    const stage = stages.find((item) => item.type === type && item.startDate && item.endDate);
    return stage ? (edge === 'start' ? stage.startDate : stage.endDate) : null;
  };
  return TIMELINE_RULES.flatMap((rule) => {
    const date = dateOf(rule.stage, rule.edge);
    const otherDate = dateOf(rule.other, rule.otherEdge);
    return date && otherDate && !holds(rule.relation, date, otherDate)
      ? [{ rule, date, otherDate }]
      : [];
  });
}

/** The same rule told from the other stage: "A not before B" is "B not after A". */
const INVERSE: Record<Relation, Relation> = {
  notBefore: 'notAfter',
  notAfter: 'notBefore',
  after: 'before',
  before: 'after',
  sameDay: 'sameDay',
};

const VERB: Record<Edge, string> = { start: 'empezar', end: 'terminar' };
const POINT: Record<Edge, string> = { start: 'inicio', end: 'fin' };

/** A rule as seen from one of its two stages. */
interface Side {
  subject: StageType;
  edge: Edge;
  relation: Relation;
  other: StageType;
  otherEdge: Edge;
  otherDate: string;
  reason?: string;
}

function sideOf(broken: RuleBreak, subject: StageType): Side {
  const { rule } = broken;
  return rule.stage === subject
    ? { ...rule, subject, otherDate: broken.otherDate }
    : {
        subject,
        edge: rule.otherEdge,
        relation: INVERSE[rule.relation],
        other: rule.stage,
        otherEdge: rule.edge,
        otherDate: broken.date,
        reason: rule.reason,
      };
}

/** `«Convocatoria» no puede empezar antes del inicio de «Configuración» (01/10/2026 · 8:00 a. m.).` */
function sentence(side: Side): string {
  const who = `«${STAGE_LABELS[side.subject]}»`;
  const verb = VERB[side.edge];
  const reference = `${POINT[side.otherEdge]} de «${STAGE_LABELS[side.other]}» (${formatStageDateNumeric(side.otherDate)})`;
  const reason = side.reason ? `, ${side.reason}` : '';
  switch (side.relation) {
    case 'notBefore':
      return `${who} no puede ${verb} antes del ${reference}${reason}.`;
    case 'notAfter':
      return `${who} no puede ${verb} después del ${reference}${reason}.`;
    case 'after':
      return `${who} debe ${verb} después del ${reference}${reason}.`;
    case 'before':
      return `${who} debe ${verb} antes del ${reference}${reason}.`;
    case 'sameDay':
      return `${who} debe ${verb} el mismo día que «${STAGE_LABELS[side.other]}» (${formatStageDateNumeric(side.otherDate)})${reason}.`;
  }
}

/**
 * What the timeline says about a broken rule: the rule and the date that breaks it (no final
 * period: the date already ends with the one of "a. m." or "p. m.").
 */
export function ruleBreakText(broken: RuleBreak): string {
  const now = broken.rule.edge === 'start' ? 'empieza' : 'termina';
  return `${sentence(sideOf(broken, broken.rule.stage))} Ahora ${now} el ${formatStageDateNumeric(broken.date)}`;
}

/** The stages a broken rule involves, to mark them in the timeline. */
export function brokenStages(breaks: readonly RuleBreak[]): Set<StageType> {
  return new Set(breaks.flatMap((broken) => [broken.rule.stage, broken.rule.other]));
}

/** The timeline as it would be if `type` had the dates of the draft (what the rules are checked on). */
export function withDraft(
  stages: readonly EventStageDto[],
  type: StageType | null,
  draft: StageDraft,
): Dated[] {
  const range = type ? draftRange(draft) : null;
  if (!type || !range) {
    return [...stages];
  }
  return [...stages.filter((stage) => stage.type !== type), { type, ...range }];
}

/**
 * The broken rules the timeline shows. The dates typed in the form count only for a stage that is
 * already in the timeline; a stage that is not saved yet reports its problems in the form alone.
 */
export function timelineConflicts(
  saved: readonly EventStageDto[],
  type: StageType | null,
  draft: StageDraft,
): RuleBreak[] {
  const editing = !!type && saved.some((stage) => stage.type === type);
  return ruleBreaks(editing ? withDraft(saved, type, draft) : saved);
}

/** The message under each input of the stage being edited. */
export interface StageIssues {
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
}

export interface StageValidation {
  issues: StageIssues;
  /** All four values are filled in. */
  complete: boolean;
  /** Complete and with nothing to correct: it can be saved. */
  valid: boolean;
  /** The rules of the timeline this stage would break. */
  breaks: RuleBreak[];
}

/**
 * The input a broken rule is shown under: the date, or the time when both dates are the same day
 * (then only the time can be wrong).
 */
function fieldOf(side: Side, draft: StageDraft): keyof StageIssues {
  const ownDate = side.edge === 'start' ? draft.startDate : draft.endDate;
  const sameDate = side.relation !== 'sameDay' && isoToZone(side.otherDate).date === ownDate;
  if (side.edge === 'start') {
    return sameDate ? 'startTime' : 'startDate';
  }
  return sameDate ? 'endTime' : 'endDate';
}

/**
 * Checks the draft of a stage: its end must be after its start and, once both are filled in, it
 * must keep the rules of the timeline with the other stages. Missing values are not an error, they
 * only keep it from saving.
 */
export function validateDraft(
  type: StageType,
  draft: StageDraft,
  stages: readonly EventStageDto[],
): StageValidation {
  const issues: StageIssues = {};
  const start = zoneToIso(draft.startDate, draft.startTime);
  const end = zoneToIso(draft.endDate, draft.endTime);
  const complete = !!start && !!end;

  if (start && end && new Date(end) <= new Date(start)) {
    const message = `El fin debe ser posterior al inicio (${formatStageDateNumeric(start)}).`;
    if (draft.endDate < draft.startDate) {
      issues.endDate = message;
    } else {
      issues.endTime = message;
    }
  }

  const breaks = complete
    ? ruleBreaks(withDraft(stages, type, draft)).filter(
        (broken) => broken.rule.stage === type || broken.rule.other === type,
      )
    : [];
  for (const broken of breaks) {
    const side = sideOf(broken, type);
    issues[fieldOf(side, draft)] ??= sentence(side);
  }
  return { issues, complete, valid: complete && !Object.keys(issues).length, breaks };
}
