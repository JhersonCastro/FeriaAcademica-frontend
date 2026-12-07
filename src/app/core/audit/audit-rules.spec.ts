import { formatStageDateTime24 } from '../events/stage-plan';
import {
  AUDIT_METHODS,
  AUDIT_RESOURCES,
  EMPTY_FILTERS,
  filtersError,
  hasFilters,
  methodChip,
  methodMeaning,
  pageWindow,
  routeLabel,
  shortId,
  statusView,
  toAuditQuery,
  totalPages,
  userLabel,
} from './audit-rules';

describe('audit rules', () => {
  it('lists the controllers that are recorded and the methods that can be', () => {
    expect(AUDIT_RESOURCES).toHaveLength(11);
    expect(AUDIT_RESOURCES).toContain('Auth');
    expect(AUDIT_METHODS).toEqual(['POST', 'PUT', 'PATCH', 'DELETE']);
  });

  describe('methods', () => {
    it('colours creating, editing and deleting differently', () => {
      expect(methodChip('POST')).toBe('chip--info');
      expect(methodChip('PUT')).toBe('chip--warning');
      expect(methodChip('PATCH')).toBe('chip--warning');
      expect(methodChip('DELETE')).toBe('chip--danger');
      expect(methodChip('post')).toBe('chip--info');
      expect(methodChip('TRACE')).toBe('chip--neutral');
    });

    it('says what each one means', () => {
      expect(methodMeaning('POST')).toBe('Crear o ejecutar una acción');
      expect(methodMeaning('PUT')).toBe('Editar');
      expect(methodMeaning('DELETE')).toBe('Eliminar');
    });
  });

  describe('statusView', () => {
    it('shows an accepted request as its code, in green', () => {
      expect(statusView(200)).toEqual({ label: '200', chip: 'chip--success', rejected: false });
      expect(statusView(204).rejected).toBe(false);
    });

    it('marks 400 or more as rejected, in red', () => {
      expect(statusView(401)).toEqual({
        label: '401 · Rechazado',
        chip: 'chip--danger',
        rejected: true,
      });
      expect(statusView(400).label).toBe('400 · Rechazado');
      expect(statusView(403).rejected).toBe(true);
    });

    it('tells a server error apart', () => {
      expect(statusView(500)).toEqual({
        label: '500 · Error',
        chip: 'chip--danger',
        rejected: true,
      });
    });
  });

  describe('userLabel', () => {
    it('is the name when there is one', () => {
      expect(userLabel({ userId: 'u1', userName: 'Carolina Coordinadora' })).toBe(
        'Carolina Coordinadora',
      );
    });

    it('says anonymous for a request without a session, such as a failed login', () => {
      expect(userLabel({ userId: null, userName: null })).toBe('Anónimo (sin sesión)');
    });

    it('does not call anonymous a person whose account is gone', () => {
      expect(userLabel({ userId: 'u1', userName: null })).toBe('Cuenta eliminada');
    });
  });

  describe('routeLabel and shortId', () => {
    it('drops the type of the route values', () => {
      expect(routeLabel('api/events/{id:guid}/roles/{userId:guid}/{role}')).toBe(
        'api/events/{id}/roles/{userId}/{role}',
      );
      expect(routeLabel('api/auth/login')).toBe('api/auth/login');
    });

    it('keeps the first characters of an id', () => {
      expect(shortId('c0000000-0000-0000-0000-000000000001')).toBe('c0000000…');
    });
  });

  describe('dates of the log', () => {
    it('writes a UTC instant as Colombia day and 24-hour clock', () => {
      // 15:16 UTC is 10:16 in Colombia.
      expect(formatStageDateTime24('2026-12-07T15:16:00Z')).toBe('7 dic 2026, 10:16');
      // Past 5 a. m. UTC is still the previous evening there.
      expect(formatStageDateTime24('2026-12-08T03:05:00Z')).toBe('7 dic 2026, 22:05');
    });

    it('sends the first and last instant of Colombia days as UTC', () => {
      const query = toAuditQuery({ ...EMPTY_FILTERS, from: '2026-12-07', to: '2026-12-07' }, 1);

      // 00:00 in Colombia is 05:00 UTC; the day ends one millisecond before the next one starts.
      expect(query.from).toBe('2026-12-07T05:00:00.000Z');
      expect(query.to).toBe('2026-12-08T04:59:59.999Z');
    });

    it('works across the end of a month and a year', () => {
      expect(toAuditQuery({ ...EMPTY_FILTERS, to: '2026-12-31' }, 1).to).toBe(
        '2027-01-01T04:59:59.999Z',
      );
      expect(toAuditQuery({ ...EMPTY_FILTERS, to: '2026-02-28' }, 1).to).toBe(
        '2026-03-01T04:59:59.999Z',
      );
    });

    it('refuses a range that ends before it starts', () => {
      expect(filtersError({ from: '2026-12-08', to: '2026-12-07' })).toContain('«Desde»');
      expect(filtersError({ from: '2026-12-07', to: '2026-12-07' })).toBeNull();
      expect(filtersError({ from: '', to: '2026-12-07' })).toBeNull();
    });
  });

  describe('toAuditQuery', () => {
    it('sends only the filters that are set, with the page', () => {
      expect(toAuditQuery(EMPTY_FILTERS, 3)).toEqual({ page: 3, pageSize: 20 });
      expect(
        toAuditQuery({ ...EMPTY_FILTERS, userId: 'u1', resource: 'Events', method: 'PUT' }, 1, 50),
      ).toEqual({ userId: 'u1', resource: 'Events', method: 'PUT', page: 1, pageSize: 50 });
    });
  });

  describe('hasFilters', () => {
    it('is true as soon as one filter is set', () => {
      expect(hasFilters(EMPTY_FILTERS)).toBe(false);
      expect(hasFilters({ ...EMPTY_FILTERS, method: 'POST' })).toBe(true);
    });
  });

  describe('pagination', () => {
    it('counts at least one page, also when there are no rows', () => {
      expect(totalPages(366, 20)).toBe(19);
      expect(totalPages(360, 20)).toBe(18);
      expect(totalPages(1, 20)).toBe(1);
      expect(totalPages(0, 20)).toBe(1);
    });

    it('shows the first pages and the last, as in the design', () => {
      expect(pageWindow(1, 19)).toEqual([1, 2, 3, '…', 19]);
      expect(pageWindow(2, 19)).toEqual([1, 2, 3, '…', 19]);
    });

    it('shows the pages around the current one in the middle', () => {
      expect(pageWindow(3, 19)).toEqual([1, 2, 3, 4, '…', 19]);
      expect(pageWindow(10, 19)).toEqual([1, '…', 9, 10, 11, '…', 19]);
    });

    it('shows the last pages when the current is near the end', () => {
      expect(pageWindow(19, 19)).toEqual([1, '…', 17, 18, 19]);
      expect(pageWindow(18, 19)).toEqual([1, '…', 17, 18, 19]);
    });

    it('shows a skipped single page instead of an ellipsis', () => {
      expect(pageWindow(4, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('has no ellipsis for few pages', () => {
      expect(pageWindow(1, 1)).toEqual([1]);
      expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
      expect(pageWindow(1, 0)).toEqual([]);
    });
  });
});
