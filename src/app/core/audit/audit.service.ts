import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuditLogDto, AuditQuery } from '../models/audit';
import { PagedResult } from '../models/user';

/** HU-064: the audit log of the platform, newest first. Super admin only. */
@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/api/audit-logs`;

  list(query: AuditQuery): Observable<PagedResult<AuditLogDto>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    for (const key of ['userId', 'resource', 'method', 'from', 'to'] as const) {
      const value = query[key];
      if (value) {
        params = params.set(key, value);
      }
    }
    return this.http.get<PagedResult<AuditLogDto>>(this.url, { params });
  }
}
