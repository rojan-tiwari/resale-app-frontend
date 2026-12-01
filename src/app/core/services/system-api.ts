import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { LegalInfo } from '../models/legal';
import { SystemInfo } from '../models/system-info';

/** Backend health and build information. */
@Service()
export class SystemApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  /** Proves the whole chain works: browser -> API -> database. */
  ping(): Observable<SystemInfo> {
    return this.http.get<SystemInfo>(`${this.baseUrl}/system/ping`);
  }

  /** Who runs the marketplace and which version of the terms applies, for the terms and privacy pages. Public. */
  legal(): Observable<LegalInfo> {
    return this.http.get<LegalInfo>(`${this.baseUrl}/system/legal`);
  }
}
