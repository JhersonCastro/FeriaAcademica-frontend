import { STAGE_TYPES } from '../models/labels';
import { EventStageDto } from './events.service';
import {
  admissionEnd,
  brokenStages,
  currentStage,
  draftFromStage,
  draftRange,
  emptyDraft,
  formatDuration,
  formatLongDay,
  formatLongStageDate,
  formatStageDate,
  formatStageDateNumeric,
  hasPassed,
  isRequiredStage,
  isoToZone,
  missingRequiredStages,
  registrationBlock,
  ruleBreakText,
  ruleBreaks,
  sortStages,
  stageStatusAt,
  timelineConflicts,
  validateDraft,
  withDraft,
  zoneToIso,
} from './stage-plan';

/** An ISO instant for a date and time in Colombia (UTC−5), so the tests do not depend on the browser's zone. */
const bogota = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`).toISOString();

const stage = (
  type: EventStageDto['type'],
  start: [string, string] | null,
  end: [string, string] | null,
): EventStageDto => ({
  type,
  status: 'Scheduled',
  startDate: start ? bogota(...start) : null,
  endDate: end ? bogota(...end) : null,
});

const timeline = [
  stage('Reception', ['2026-11-01', '08:00'], ['2026-11-20', '23:59']),
  stage('Evaluation', ['2026-11-21', '08:00'], ['2026-12-05', '17:00']),
];

describe('stage timeline (HU-006)', () => {
  it('converts between the inputs and ISO instants in Colombia time', () => {
    expect(zoneToIso('2026-11-20', '23:59')).toBe('2026-11-21T04:59:00.000Z');
    expect(isoToZone('2026-11-21T04:59:00.000Z')).toEqual({ date: '2026-11-20', time: '23:59' });
    expect(zoneToIso('', '08:00')).toBeNull();
    expect(zoneToIso('2026-11-20', '')).toBeNull();
  });

  it('fills the inputs from a saved stage and reads them back', () => {
    const draft = draftFromStage(timeline[0]);
    expect(draft).toEqual({
      startDate: '2026-11-01',
      startTime: '08:00',
      endDate: '2026-11-20',
      endTime: '23:59',
    });
    expect(draftRange(draft)).toEqual({
      startDate: timeline[0].startDate,
      endDate: timeline[0].endDate,
    });
    expect(draftFromStage(null)).toEqual(emptyDraft());
    expect(draftFromStage(stage('Call', null, null))).toEqual(emptyDraft());
  });

  it('writes dates the way the design does', () => {
    expect(formatStageDate(bogota('2026-10-01', '08:00'))).toBe('1 oct 2026 · 8:00 a. m.');
    expect(formatStageDate(bogota('2026-11-20', '23:59'), false)).toBe('20 nov · 11:59 p. m.');
    expect(formatStageDate(bogota('2026-12-10', '12:00'))).toBe('10 dic 2026 · 12:00 p. m.');
    expect(formatStageDateNumeric(bogota('2026-11-20', '23:59'))).toBe('20/11/2026 · 11:59 p. m.');
  });

  it('writes long dates in Colombia time, whatever the browser zone', () => {
    expect(formatLongDay(bogota('2026-12-21', '08:00'))).toBe('21 de diciembre de 2026');
    // 23:30 in Colombia is already the next day in UTC, but the day stays the Colombian one.
    expect(formatLongDay(bogota('2026-12-31', '23:30'))).toBe('31 de diciembre de 2026');
    expect(formatLongStageDate(bogota('2026-12-12', '10:16'))).toBe(
      '12 de diciembre de 2026, 10:16 a. m.',
    );
    expect(formatLongStageDate(bogota('2026-12-09', '00:05'))).toBe(
      '9 de diciembre de 2026, 12:05 a. m.',
    );
  });

  it('writes the duration of a stage', () => {
    const start = bogota('2026-11-01', '08:00');
    expect(formatDuration(start, bogota('2026-11-20', '23:59'))).toBe('19 días y 15 h 59 min');
    expect(formatDuration(start, bogota('2026-11-02', '08:00'))).toBe('1 día');
    expect(formatDuration(start, bogota('2026-11-01', '10:30'))).toBe('2 h 30 min');
    expect(formatDuration(start, start)).toBeNull();
  });

  it('orders the stages by their start, the ones without dates last', () => {
    const sorted = sortStages([
      stage('Results', ['2026-12-10', '09:00'], ['2026-12-10', '12:00']),
      stage('Call', null, null),
      stage('Configuration', ['2026-10-01', '08:00'], ['2026-10-14', '18:00']),
    ]);
    expect(sorted.map((item) => item.type)).toEqual(['Configuration', 'Results', 'Call']);
  });

  describe('validation', () => {
    it('accepts stages that overlap when no rule forbids it', () => {
      const draft = { ...draftFromStage(timeline[1]), startDate: '2026-11-15' };
      expect(validateDraft('Evaluation', draft, timeline)).toMatchObject({
        valid: true,
        complete: true,
        issues: {},
        breaks: [],
      });
    });

    it('checks the rules of the timeline for the stage being edited', () => {
      const draft = {
        startDate: '2026-11-02',
        startTime: '08:00',
        endDate: '2026-11-20',
        endTime: '23:00',
      };
      const result = validateDraft('Admission', draft, timeline);
      expect(result.valid).toBe(false);
      expect(result.issues.startDate).toBe(
        '«Admisión» debe empezar el mismo día que «Recepción de trabajos» (01/11/2026 · 8:00 a. m.).',
      );
      // Both ends are on 20 Nov: only the time can be wrong.
      expect(result.issues.endTime).toBe(
        '«Admisión» debe terminar después del fin de «Recepción de trabajos» (20/11/2026 · 11:59 p. m.), ' +
          'para que los revisores alcancen a leer los trabajos de última hora.',
      );

      const fits = { ...draft, startDate: '2026-11-01', endDate: '2026-11-25', endTime: '18:00' };
      expect(validateDraft('Admission', fits, timeline).valid).toBe(true);
    });

    it('tells a broken rule from the other stage too', () => {
      const saved = [stage('Admission', ['2026-11-01', '08:00'], ['2026-11-25', '18:00'])];
      const reception = {
        startDate: '2026-11-01',
        startTime: '08:00',
        endDate: '2026-11-26',
        endTime: '00:00',
      };
      expect(validateDraft('Reception', reception, saved).issues.endDate).toBe(
        '«Recepción de trabajos» debe terminar antes del fin de «Admisión» (25/11/2026 · 6:00 p. m.), ' +
          'para que los revisores alcancen a leer los trabajos de última hora.',
      );
    });

    it('compares the days in Colombia, as the person sees them', () => {
      const nomination = (startDate: string, startTime: string) => ({
        startDate,
        startTime,
        endDate: '2026-11-10',
        endTime: '18:00',
      });
      // 8:00 p. m. and 11:59 p. m. are already 2 Nov in UTC, but still 1 Nov in Colombia.
      expect(validateDraft('Nomination', nomination('2026-11-01', '20:00'), timeline).valid).toBe(
        true,
      );
      expect(validateDraft('Nomination', nomination('2026-11-01', '23:59'), timeline).valid).toBe(
        true,
      );
      expect(
        validateDraft('Nomination', nomination('2026-11-02', '00:00'), timeline).issues.startDate,
      ).toBe(
        '«Nominación» debe empezar el mismo día que «Recepción de trabajos» (01/11/2026 · 8:00 a. m.).',
      );
    });

    it('does not accept an end that is not after the start', () => {
      const draft = {
        startDate: '2026-11-21',
        startTime: '08:00',
        endDate: '2026-11-21',
        endTime: '07:00',
      };
      expect(validateDraft('Evaluation', draft, timeline).issues.endTime).toBe(
        'El fin debe ser posterior al inicio (21/11/2026 · 8:00 a. m.).',
      );
      expect(
        validateDraft('Evaluation', { ...draft, endDate: '2026-11-20' }, timeline).issues.endDate,
      ).toBe('El fin debe ser posterior al inicio (21/11/2026 · 8:00 a. m.).');
    });

    it('only keeps an incomplete stage from saving, without a message', () => {
      const result = validateDraft('Call', { ...emptyDraft(), startDate: '2026-10-15' }, timeline);
      expect(result).toMatchObject({ complete: false, valid: false, issues: {} });
    });

    it('compares with the other saved stages, not with the stage itself', () => {
      const draft = draftFromStage(timeline[0]);
      expect(validateDraft('Reception', draft, timeline).valid).toBe(true);
    });
  });

  describe('rules of the timeline', () => {
    const results = stage('Results', ['2026-12-01', '09:00'], ['2026-12-10', '12:00']);
    /** Starts after Evaluation ends: the timeline with it keeps every rule. */
    const laterResults = stage('Results', ['2026-12-06', '09:00'], ['2026-12-10', '12:00']);

    it('finds the broken rules and the stages they involve', () => {
      expect(ruleBreaks(timeline)).toEqual([]);

      const breaks = ruleBreaks([...timeline, results]);
      expect(breaks.map((broken) => [broken.rule.stage, broken.rule.other])).toEqual([
        ['Results', 'Evaluation'],
      ]);
      expect([...brokenStages(breaks)]).toEqual(['Results', 'Evaluation']);
      expect(ruleBreakText(breaks[0])).toBe(
        '«Resultados» no puede empezar antes del fin de «Evaluación» (05/12/2026 · 5:00 p. m.). ' +
          'Ahora empieza el 01/12/2026 · 9:00 a. m.',
      );
    });

    it('relates the days of the fair to the stages around them', () => {
      const event = stage('Event', ['2026-11-24', '08:00'], ['2026-11-26', '18:00']);
      const breaks = ruleBreaks([
        event,
        stage('Admission', ['2026-11-01', '08:00'], ['2026-11-25', '18:00']),
        stage('Registration', ['2026-11-24', '08:00'], ['2026-11-26', '18:00']),
      ]);
      expect(ruleBreakText(breaks[0])).toBe(
        '«Admisión» no puede terminar después del inicio de «Evento» (24/11/2026 · 8:00 a. m.). ' +
          'Ahora termina el 25/11/2026 · 6:00 p. m.',
      );
      expect(ruleBreakText(breaks[1])).toBe(
        '«Inscripciones» debe empezar antes del inicio de «Evento» (24/11/2026 · 8:00 a. m.). ' +
          'Ahora empieza el 24/11/2026 · 8:00 a. m.',
      );
      expect(breaks).toHaveLength(2);
    });

    it('skips a rule while one of its stages has no dates', () => {
      expect(
        ruleBreaks([
          stage('Configuration', ['2026-10-01', '08:00'], ['2026-10-14', '18:00']),
          stage('Call', null, null),
        ]),
      ).toEqual([]);
    });

    it('compares the "same day" rules by the day in Colombia, not by the day in UTC', () => {
      const sameDayBreaks = (admissionStart: [string, string]) =>
        ruleBreaks([
          stage('Reception', ['2026-11-01', '08:00'], ['2026-11-20', '23:59']),
          stage('Admission', admissionStart, ['2026-11-25', '18:00']),
        ]).filter((broken) => broken.rule.relation === 'sameDay');

      // 22:00 in Colombia is 03:00 UTC of the next day, yet both stages start on 1 November there.
      expect(sameDayBreaks(['2026-11-01', '22:00'])).toEqual([]);
      // 23:00 on 31 October is already 1 November in UTC, but it is another day in Colombia.
      expect(sameDayBreaks(['2026-10-31', '23:00'])).toHaveLength(1);
    });

    it('applies the draft of the stage being edited to the timeline', () => {
      const late = {
        startDate: '2026-11-21',
        startTime: '08:00',
        endDate: '2026-12-08',
        endTime: '17:00',
      };
      const saved = [...timeline, laterResults];
      expect(ruleBreaks(saved)).toEqual([]);
      expect(ruleBreaks(withDraft(saved, 'Evaluation', late))).toHaveLength(1);

      const added = withDraft(timeline, 'Results', {
        startDate: '2026-12-10',
        startTime: '09:00',
        endDate: '2026-12-10',
        endTime: '12:00',
      });
      expect(added.map((item) => item.type)).toEqual(['Reception', 'Evaluation', 'Results']);
      expect(withDraft(timeline, 'Evaluation', emptyDraft())).toEqual(timeline);
    });

    it('shows the problems of a stage that is not saved only in the form', () => {
      const early = {
        startDate: '2026-11-30',
        startTime: '08:00',
        endDate: '2026-12-02',
        endTime: '17:00',
      };
      // Results is not in the timeline: it does not make Evaluation look wrong.
      expect(timelineConflicts(timeline, 'Results', early)).toEqual([]);
      // Evaluation is saved: its draft does count.
      const late = { ...draftFromStage(timeline[1]), endDate: '2026-12-08' };
      expect(timelineConflicts([...timeline, laterResults], 'Evaluation', late)).toHaveLength(1);
      // Nothing is being edited.
      expect(timelineConflicts(timeline, null, emptyDraft())).toEqual([]);
    });
  });

  describe('required stages', () => {
    it('are all but Call, Nomination and Registration, as in the backend', () => {
      expect(STAGE_TYPES.filter((type) => !isRequiredStage(type))).toEqual([
        'Call',
        'Nomination',
        'Registration',
      ]);
    });

    it('lists the ones still missing, counting a stage without dates as missing', () => {
      expect(missingRequiredStages(timeline)).toEqual([
        'Configuration',
        'Admission',
        'Event',
        'Results',
        'Publication',
      ]);
      expect(missingRequiredStages([...timeline, stage('Results', null, null)])).toContain(
        'Results',
      );
    });
  });

  describe('the Admission stage and the reviews', () => {
    const at = (date: string, time: string) => new Date(bogota(date, time)).getTime();
    const admission = stage('Admission', ['2026-11-01', '08:00'], ['2026-11-25', '18:00']);

    it('is the end of the Admission stage', () => {
      expect(admissionEnd([...timeline, admission])).toBe(bogota('2026-11-25', '18:00'));
    });

    it('is nothing without that stage, with a stage without dates or with a disabled one', () => {
      expect(admissionEnd(timeline)).toBeNull();
      expect(admissionEnd([stage('Admission', null, null)])).toBeNull();
      expect(admissionEnd([{ ...admission, status: 'Disabled' }])).toBeNull();
    });

    it('has passed from the end instant on', () => {
      const end = bogota('2026-11-25', '18:00');
      expect(hasPassed(end, at('2026-11-25', '17:59'))).toBe(false);
      expect(hasPassed(end, at('2026-11-25', '18:00'))).toBe(true);
      expect(hasPassed(end, at('2026-12-01', '09:00'))).toBe(true);
      expect(hasPassed(null, at('2026-12-01', '09:00'))).toBe(false);
    });
  });

  describe('registrations (Mi QR)', () => {
    const at = (date: string, time: string) => new Date(bogota(date, time)).getTime();
    const registration = stage('Registration', ['2026-11-01', '08:00'], ['2026-11-20', '18:00']);

    it('are open from the start of the Registration stage until its end', () => {
      expect(registrationBlock([registration], at('2026-11-01', '08:00'))).toBeNull();
      expect(registrationBlock([registration], at('2026-11-10', '12:00'))).toBeNull();
      expect(registrationBlock([registration], at('2026-11-20', '17:59'))).toBeNull();
    });

    it('are not open yet before the stage starts, and say from when', () => {
      expect(registrationBlock([registration], at('2026-10-01', '08:00'))).toEqual({
        title: 'Las inscripciones aún no abren',
        text: 'Podrás inscribirte desde el 1 nov 2026 · 8:00 a. m.',
      });
      expect(registrationBlock([registration], at('2026-11-01', '07:59'))).not.toBeNull();
    });

    it('are closed once the stage ends, the end instant included', () => {
      expect(registrationBlock([registration], at('2026-11-20', '18:00'))).toEqual({
        title: 'Inscripciones cerradas',
        text: 'Las inscripciones de esta feria cerraron el 20 nov 2026 · 6:00 p. m.',
      });
      expect(registrationBlock([registration], at('2026-12-31', '12:00'))?.title).toBe(
        'Inscripciones cerradas',
      );
    });

    it('need the Registration stage', () => {
      expect(registrationBlock(timeline, Date.now())).toEqual({
        title: 'Inscripciones cerradas',
        text: 'Esta feria no tiene la etapa «Inscripciones», así que no admite inscripciones de asistentes.',
      });
    });

    it('set no limit while the Registration stage has no dates', () => {
      expect(registrationBlock([stage('Registration', null, null)], Date.now())).toBeNull();
    });
  });

  it('tells the state of a stage from the current time', () => {
    const call = stage('Call', ['2026-05-10', '08:00'], ['2026-05-20', '18:00']);
    const at = (date: string, time: string) => new Date(bogota(date, time)).getTime();

    expect(stageStatusAt(call, at('2026-05-09', '23:59'))).toBe('Scheduled');
    expect(stageStatusAt(call, at('2026-05-10', '08:00'))).toBe('Open');
    expect(stageStatusAt(call, at('2026-05-15', '12:00'))).toBe('Open');
    expect(stageStatusAt(call, at('2026-05-20', '18:00'))).toBe('Closed');
    expect(stageStatusAt(call, at('2026-06-01', '09:00'))).toBe('Closed');
  });

  it('names the stage a fair is in, the next one, or that all ended', () => {
    const stages = [
      stage('Call', ['2026-05-01', '08:00'], ['2026-05-10', '18:00']),
      stage('Reception', ['2026-05-11', '08:00'], ['2026-05-20', '18:00']),
      stage('Evaluation', ['2026-06-01', '08:00'], ['2026-06-10', '18:00']),
    ];
    const at = (date: string, time: string) => new Date(bogota(date, time)).getTime();

    expect(currentStage(stages, at('2026-05-15', '12:00'))).toEqual({
      kind: 'current',
      type: 'Reception',
    });
    // Between two stages nothing runs: the next one is named.
    expect(currentStage(stages, at('2026-05-25', '12:00'))).toEqual({
      kind: 'next',
      type: 'Evaluation',
    });
    expect(currentStage(stages, at('2026-04-01', '12:00'))).toEqual({ kind: 'next', type: 'Call' });
    expect(currentStage(stages, at('2026-07-01', '12:00'))).toEqual({
      kind: 'finished',
      type: null,
    });
  });

  it('has no current stage while the timeline has no dated stages', () => {
    expect(currentStage([], Date.now())).toBeNull();
    expect(currentStage([stage('Call', null, null)], Date.now())).toBeNull();
  });

  it('keeps the backend state when the stage has no dates or the backend already moved it', () => {
    const now = Date.now();
    expect(stageStatusAt(stage('Call', null, null), now)).toBe('Scheduled');
    expect(stageStatusAt({ ...stage('Call', null, null), status: 'Open' }, now)).toBe('Open');
    const dated = stage('Call', ['2020-01-01', '08:00'], ['2020-01-02', '08:00']);
    expect(stageStatusAt({ ...dated, status: 'Open' }, now)).toBe('Open');
  });
});
