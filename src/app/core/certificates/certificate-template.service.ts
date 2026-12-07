import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CertificateTemplateDto, SaveCertificateTemplateRequest } from '../models/certificate';

/** HU-062: the text of the certificates of a fair. Coordinator only. */
@Injectable({ providedIn: 'root' })
export class CertificateTemplateService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/api/events`;

  /** The fair's own template, or the default text (`isDefault`) when it has none. */
  get(eventId: string): Observable<CertificateTemplateDto> {
    return this.http.get<CertificateTemplateDto>(this.templateUrl(eventId));
  }

  /** Creates the template or replaces it; 400 when a rule fails (length, unknown placeholder). */
  save(eventId: string, request: SaveCertificateTemplateRequest): Observable<void> {
    return this.http.put<void>(this.templateUrl(eventId), request);
  }

  private templateUrl(eventId: string): string {
    return `${this.apiUrl}/${encodeURIComponent(eventId)}/certificate-template`;
  }
}
