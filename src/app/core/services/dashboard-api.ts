import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { MemberDashboard } from '../models/dashboard';

/** The signed-in member's own overview. HTTP only. (The administrator's overview is `AdminApi.dashboard()`.) */
@Service()
export class DashboardApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/dashboard`;

  /** The member's listings by status, views, who saved their ads, what they have not read, and their newest listings. */
  mine(): Observable<MemberDashboard> {
    return this.http.get<MemberDashboard>(this.url);
  }
}
