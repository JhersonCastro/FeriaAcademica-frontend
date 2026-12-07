import { WorkArtifactDto } from '../models/work';
import {
  artifactHref,
  artifactName,
  artifactRows,
  attemptArtifactCount,
  canReplace,
  canReturnToDraft,
  canSubmitFinalVersion,
  canWithdraw,
  decisionError,
  isDeadlinePassed,
  isHttpUrl,
  isReceptionNotOpen,
  queuePositionOf,
  reviewsNewestFirst,
  sendRequirements,
} from './work-rules';

function artifact(
  type: WorkArtifactDto['type'],
  version: number,
  attempt = 1,
  isFinal = false,
): WorkArtifactDto {
  return {
    id: `${type}-${version}`,
    type,
    version,
    attempt,
    fileUrl: null,
    linkUrl: `https://example.org/${type}/${version}`,
    uploadedAt: '2026-10-28T12:00:00Z',
    isFinal,
  };
}

describe('artifactRows', () => {
  it('puts the current attempt first and marks its artifacts as current', () => {
    const rows = artifactRows(
      [
        artifact('Document', 1, 1),
        artifact('Video', 1, 1),
        artifact('Poster', 1, 2),
        artifact('Document', 2, 2),
      ],
      2,
    );

    expect(rows.map((row) => [row.type, row.version, row.attempt, row.current])).toEqual([
      ['Document', 2, 2, true],
      ['Poster', 1, 2, true],
      ['Document', 1, 1, false],
      ['Video', 1, 1, false],
    ]);
  });

  it('keeps every version of the same attempt as current', () => {
    const rows = artifactRows([artifact('Document', 1), artifact('Document', 2)], 1);
    expect(rows.map((row) => [row.version, row.current])).toEqual([
      [2, true],
      [1, true],
    ]);
  });

  it('returns an empty list when there are no artifacts', () => {
    expect(artifactRows([], 1)).toEqual([]);
  });
});

describe('attemptArtifactCount', () => {
  it('counts the artifacts of the attempt without the final version', () => {
    const artifacts = [
      artifact('Document', 1, 1),
      artifact('Document', 2, 2),
      artifact('Poster', 1, 2),
      artifact('Document', 3, 2, true),
    ];
    expect(attemptArtifactCount(artifacts, 2)).toBe(2);
    expect(attemptArtifactCount(artifacts, 1)).toBe(1);
    expect(attemptArtifactCount(artifacts, 3)).toBe(0);
  });
});

describe('reviewsNewestFirst', () => {
  it('orders reviews by attempt, newest first', () => {
    const reviews = reviewsNewestFirst([
      { attempt: 1, result: 'SentBack', observations: 'a', resolvedAt: null },
      { attempt: 2, result: 'Admitted', observations: null, resolvedAt: null },
    ]);
    expect(reviews.map((review) => review.attempt)).toEqual([2, 1]);
  });
});

describe('isReceptionNotOpen', () => {
  const now = new Date('2026-10-30T12:00:00Z');

  it('is true only before the Reception stage starts', () => {
    expect(isReceptionNotOpen('2026-11-01T13:00:00Z', now)).toBe(true);
    expect(isReceptionNotOpen('2026-10-30T12:00:00Z', now)).toBe(false);
    expect(isReceptionNotOpen(null, now)).toBe(false);
    expect(isReceptionNotOpen(undefined, now)).toBe(false);
  });
});

describe('isDeadlinePassed', () => {
  const now = new Date('2026-10-30T12:00:00Z');

  it('is false without a deadline', () => {
    expect(isDeadlinePassed(null, now)).toBe(false);
  });

  it('compares against the deadline', () => {
    expect(isDeadlinePassed('2026-10-31T04:59:00Z', now)).toBe(false);
    expect(isDeadlinePassed('2026-10-29T23:59:00Z', now)).toBe(true);
  });
});

describe('canReplace', () => {
  const now = new Date('2026-10-30T12:00:00Z');
  const open = '2026-11-05T00:00:00Z';
  const closed = '2026-10-01T00:00:00Z';

  it.each(['Draft', 'Submitted'] as const)('allows %s before the deadline', (status) => {
    expect(canReplace(status, open, now)).toBe(true);
  });

  it('blocks every status after the deadline (HU-012 criterion 3)', () => {
    expect(canReplace('Draft', closed, now)).toBe(false);
    expect(canReplace('Submitted', closed, now)).toBe(false);
  });

  it.each(['InReview', 'Admitted', 'RejectedDefinitively', 'Cancelled'] as const)(
    'blocks %s even with time left',
    (status) => {
      expect(canReplace(status, open, now)).toBe(false);
    },
  );
});

describe('canSubmitFinalVersion (HU-030)', () => {
  it.each(['Admitted', 'Evaluated'] as const)(
    'allows an approved work (%s) without one',
    (status) => {
      expect(canSubmitFinalVersion(status, [])).toBe(true);
      expect(canSubmitFinalVersion(status, [{ isFinal: false }, {}])).toBe(true);
    },
  );

  it('allows it only once', () => {
    expect(canSubmitFinalVersion('Admitted', [{ isFinal: false }, { isFinal: true }])).toBe(false);
  });

  it.each(['Draft', 'Submitted', 'InReview', 'RejectedDefinitively', 'Cancelled'] as const)(
    'blocks a work that is not approved (%s)',
    (status) => {
      expect(canSubmitFinalVersion(status, [])).toBe(false);
    },
  );
});

describe('canWithdraw', () => {
  it('lets only a draft be withdrawn, which cancels it', () => {
    expect(canWithdraw('Draft')).toBe(true);
    expect(canWithdraw('Submitted')).toBe(false);
    expect(canWithdraw('InReview')).toBe(false);
    expect(canWithdraw('Cancelled')).toBe(false);
  });
});

describe('canReturnToDraft (HU-018)', () => {
  const now = new Date('2026-10-30T12:00:00Z');

  it('allows a submitted work before the deadline', () => {
    expect(canReturnToDraft('Submitted', '2026-11-05T00:00:00Z', now)).toBe(true);
    expect(canReturnToDraft('Submitted', null, now)).toBe(true);
  });

  it('blocks it after the deadline', () => {
    expect(canReturnToDraft('Submitted', '2026-10-01T00:00:00Z', now)).toBe(false);
  });

  it.each(['Draft', 'InReview', 'Admitted', 'RejectedDefinitively', 'Cancelled'] as const)(
    'blocks %s: once a reviewer opens it, it can no longer be withdrawn',
    (status) => {
      expect(canReturnToDraft(status, '2026-11-05T00:00:00Z', now)).toBe(false);
    },
  );
});

describe('sendRequirements (HU-017)', () => {
  const now = new Date('2026-10-30T12:00:00Z');

  it('asks for an artifact and an open call', () => {
    expect(sendRequirements(0, '2026-11-05T00:00:00Z', now).map((item) => item.met)).toEqual([
      false,
      true,
    ]);
    expect(sendRequirements(2, '2026-10-01T00:00:00Z', now).map((item) => item.met)).toEqual([
      true,
      false,
    ]);
  });

  it('is complete with an artifact and no deadline problem', () => {
    expect(sendRequirements(1, null, now).every((item) => item.met)).toBe(true);
  });
});

describe('decisionError (HU-021)', () => {
  it('requires a decision', () => {
    expect(decisionError(null, 'algo')).toBe('Selecciona una decisión.');
  });

  it('lets an approval go without feedback', () => {
    expect(decisionError('Approved', '')).toBeNull();
  });

  it.each(['SendBack', 'Rejected'] as const)('requires feedback for %s', (decision) => {
    expect(decisionError(decision, '   ')).not.toBeNull();
    expect(decisionError(decision, 'Incluye la calibración de los sensores.')).toBeNull();
  });
});

describe('isHttpUrl', () => {
  it.each(['https://drive.google.com/file/d/1', 'http://example.org/a.pdf'])(
    'accepts %s',
    (url) => {
      expect(isHttpUrl(url)).toBe(true);
    },
  );

  it.each(['', 'drive.google.com/file', 'ftp://example.org/a.pdf', 'javascript:alert(1)'])(
    'rejects "%s"',
    (url) => {
      expect(isHttpUrl(url)).toBe(false);
    },
  );
});

describe('artifactHref (T-12)', () => {
  it('opens a link as it is', () => {
    expect(
      artifactHref({ fileUrl: null, linkUrl: 'https://youtu.be/x' }, 'https://api.feria.co'),
    ).toBe('https://youtu.be/x');
  });

  it('puts the API origin in front of an uploaded file', () => {
    expect(
      artifactHref({ fileUrl: '/api/works/w1/files/f1', linkUrl: null }, 'https://api.feria.co'),
    ).toBe('https://api.feria.co/api/works/w1/files/f1');
  });

  it('keeps the file path when the API is on the same origin', () => {
    expect(artifactHref({ fileUrl: '/api/works/w1/files/f1', linkUrl: null }, '')).toBe(
      '/api/works/w1/files/f1',
    );
  });

  it('is null when there is nothing to open', () => {
    expect(artifactHref({ fileUrl: null, linkUrl: null })).toBeNull();
  });
});

describe('artifactName', () => {
  it('shows the original file name when the backend sends it', () => {
    expect(artifactName({ fileName: 'riego-v2.pdf', linkUrl: null })).toBe('riego-v2.pdf');
  });

  it('falls back to the host of a link', () => {
    expect(artifactName({ fileName: null, linkUrl: 'https://drive.google.com/file/d/1' })).toBe(
      'drive.google.com',
    );
  });

  it('is null for an uploaded file that arrives without a name', () => {
    expect(artifactName({ linkUrl: null })).toBeNull();
  });
});

describe('queuePositionOf', () => {
  it('is the position of a submitted work', () => {
    expect(queuePositionOf({ status: 'Submitted', queuePosition: 3 })).toBe(3);
    expect(queuePositionOf({ status: 'Submitted', queuePosition: 1 })).toBe(1);
  });

  it('is null once the work is not waiting any more, whatever the backend sends', () => {
    for (const status of ['Draft', 'InReview', 'Admitted', 'Evaluated', 'Cancelled'] as const) {
      expect(queuePositionOf({ status, queuePosition: 2 }), status).toBeNull();
    }
  });

  it('is null when there is no position (older backend, null, or nonsense)', () => {
    expect(queuePositionOf({ status: 'Submitted' })).toBeNull();
    expect(queuePositionOf({ status: 'Submitted', queuePosition: null })).toBeNull();
    expect(queuePositionOf({ status: 'Submitted', queuePosition: 0 })).toBeNull();
  });
});
