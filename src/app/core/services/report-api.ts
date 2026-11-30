import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { Report, ReportRequest } from '../models/report';

/** Reporting a listing. HTTP only. (An administrator's decisions on reports are in `AdminApi`.) */
@Service()
export class ReportApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/reports`;

  /**
   * Reports a live listing that is not the person's own. 400 when the reason is `OTHER` without an explanation, 404 when the ad is not live, 409
   * when the person already has a report about it that nobody has decided on, 422 for their own ad, 429 after too many reports in a day.
   */
  file(request: ReportRequest): Observable<Report> {
    return this.http.post<Report>(this.baseUrl, request);
  }
}
