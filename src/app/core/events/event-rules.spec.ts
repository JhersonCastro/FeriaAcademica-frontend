import {
  canArchive,
  canCancel,
  canClose,
  canInvite,
  canPublish,
  canScheduleStages,
  cancellationReasonError,
  isLive,
  localDateTimeToIso,
} from './event-rules';

describe('event rules', () => {
  it('cancels a fair that has not closed yet, and archives only a closed one', () => {
    expect((['Configuration', 'Published', 'InProgress'] as const).every(canCancel)).toBe(true);
    expect(canCancel('Closed')).toBe(false);
    expect(canCancel('Cancelled')).toBe(false);
    expect(canArchive('Closed')).toBe(true);
    expect(canArchive('Published')).toBe(false);
    expect(canArchive('Archived')).toBe(false);
  });

  it('asks for a cancellation reason of at most 500 characters', () => {
    expect(cancellationReasonError('   ')).toBe('Escribe el motivo de la cancelación.');
    expect(cancellationReasonError('x'.repeat(501))).toBe(
      'El motivo puede tener hasta 500 caracteres.',
    );
    expect(cancellationReasonError(' Se cruzó con el paro. ')).toBeNull();
  });

  it('takes works and reviews only in a live fair, and invitations until it closes', () => {
    expect(isLive('Published')).toBe(true);
    expect(isLive('InProgress')).toBe(true);
    expect(isLive('Configuration')).toBe(false);
    expect(isLive('Closed')).toBe(false);
    expect(canInvite('Configuration')).toBe(true);
    expect(canInvite('InProgress')).toBe(true);
    expect(canInvite('Closed')).toBe(false);
    expect(canInvite('Cancelled')).toBe(false);
  });

  it('lets the backend decide when it does not send the status', () => {
    expect(isLive(undefined)).toBe(true);
    expect(canInvite(null)).toBe(true);
  });

  it('publishes only an event that is still in configuration', () => {
    expect(canPublish('Configuration')).toBe(true);
    expect(canPublish('Published')).toBe(false);
    expect(canPublish('Closed')).toBe(false);
  });

  it('closes only a published or ongoing event', () => {
    expect(canClose('Published')).toBe(true);
    expect(canClose('InProgress')).toBe(true);
    expect(canClose('Configuration')).toBe(false);
    expect(canClose('Closed')).toBe(false);
  });

  it('stops scheduling stages once the event is over', () => {
    expect(canScheduleStages('Configuration')).toBe(true);
    expect(canScheduleStages('Published')).toBe(true);
    expect(canScheduleStages('Closed')).toBe(false);
    expect(canScheduleStages('Cancelled')).toBe(false);
  });

  it('turns a datetime-local value into an ISO instant', () => {
    const iso = localDateTimeToIso('2026-11-20T08:30');
    expect(iso).toBe(new Date(2026, 10, 20, 8, 30).toISOString());
  });

  it('returns null for an empty or invalid date', () => {
    expect(localDateTimeToIso('')).toBeNull();
    expect(localDateTimeToIso('not a date')).toBeNull();
  });
});
