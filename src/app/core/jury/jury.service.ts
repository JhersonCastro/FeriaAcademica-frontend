import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { JuryWorksDto } from '../models/jury';

/** The jury of a fair scores its approved works from 1 to 10, until the evaluation closes. */
@Injectable({ providedIn: 'root' })
export class JuryService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/api`;

  /** The approved works of the fair and the caller's score for each; 400 if not a jury member there. */
  works(eventId: string): Observable<JuryWorksDto> {
    return this.http.get<JuryWorksDto>(this.worksUrl(eventId));
  }

  /** Gives or changes the score (an integer from 1 to 10) while the evaluation is open. */
  score(eventId: string, workId: string, score: number): Observable<void> {
    return this.http.put<void>(`${this.worksUrl(eventId)}/${encodeURIComponent(workId)}/score`, {
      score,
    });
  }

  private worksUrl(eventId: string): string {
    return `${this.apiUrl}/events/${encodeURIComponent(eventId)}/jury/works`;
  }
}
