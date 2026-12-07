import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EventDashboardDto } from '../models/dashboard';

/** The coordinator's dashboard of a fair: turnout, certificates, ranking and evaluation results. */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/api/events`;

  /** 404 when the fair does not exist. The figures are computed on each call. */
  get(eventId: string): Observable<EventDashboardDto> {
    return this.http.get<EventDashboardDto>(
      `${this.apiUrl}/${encodeURIComponent(eventId)}/dashboard`,
    );
  }
}
