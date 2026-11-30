import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import {
  AdminListing,
  AdminReport,
  AdminReportQuery,
  ReportDecision,
  AdminListingQuery,
  AdminUser,
  AdminUserQuery,
  AuditLogEntry,
  AuditLogQuery,
} from '../models/admin';
import { Page } from '../models/page';

/**
 * Everything under `/api/v1/admin`, for administrators. HTTP only: nothing is kept here. The server refuses every one of these calls
 * to anybody who is not an administrator; hiding the pages from other people is a convenience.
 */
@Service()
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/admin`;

  // ------------------------------------------------------------------------------------------------------------- accounts

  /** Accounts, newest first. Every filter is optional and they combine. */
  users(query: AdminUserQuery = {}, page = 0, size = 20): Observable<Page<AdminUser>> {
    return this.http.get<Page<AdminUser>>(`${this.baseUrl}/users`, {
      params: params({ ...query, page, size }),
    });
  }

  /**
   * Suspends an account (the reason is required and goes on the audit trail). 404 for an unknown account, 409 when it is suspended already, 422 for an
   * administrator's account (including the caller's own) or a deleted one.
   */
  suspendUser(id: string, reason: string): Observable<AdminUser> {
    return this.http.post<AdminUser>(`${this.baseUrl}/users/${encodeURIComponent(id)}/suspend`, {
      reason,
    });
  }

  /** Lifts a suspension. 409 when the account is not suspended, 422 when it was deleted. */
  reactivateUser(id: string): Observable<AdminUser> {
    return this.http.post<AdminUser>(
      `${this.baseUrl}/users/${encodeURIComponent(id)}/reactivate`,
      null,
    );
  }

  // ------------------------------------------------------------------------------------------------------------ listings

  /**
   * Listings in every status, newest first (the review queue, `status=PENDING_REVIEW`, oldest first). Approving, rejecting and taking a listing down
   * go through `ListingApi.changeStatus`: the seller is told and the action is audited there.
   */
  listings(query: AdminListingQuery = {}, page = 0, size = 20): Observable<Page<AdminListing>> {
    return this.http.get<Page<AdminListing>>(`${this.baseUrl}/listings`, {
      params: params({ ...query, page, size }),
    });
  }

  // ------------------------------------------------------------------------------------------------------------- reports

  /** The queue: reports waiting for a decision come oldest first, handled ones newest first. */
  reports(query: AdminReportQuery = {}, page = 0, size = 20): Observable<Page<AdminReport>> {
    return this.http.get<Page<AdminReport>>(`${this.baseUrl}/reports`, {
      params: params({ ...query, page, size }),
    });
  }

  /**
   * Decides on a report. 400 for a take-down without a note the seller can read, 404 for an unknown report, 422 when it was already handled (it is final).
   * The reporter is notified and the decision is audited by the server.
   */
  decideReport(id: string, decision: ReportDecision): Observable<AdminReport> {
    return this.http.patch<AdminReport>(
      `${this.baseUrl}/reports/${encodeURIComponent(id)}`,
      decision,
    );
  }

  // --------------------------------------------------------------------------------------------------------- audit trail

  /** The audit trail, newest first. Every filter is optional. */
  auditLogs(query: AuditLogQuery = {}, page = 0, size = 20): Observable<Page<AuditLogEntry>> {
    return this.http.get<Page<AuditLogEntry>>(`${this.baseUrl}/audit-logs`, {
      params: params({ ...query, page, size }),
    });
  }
}

/** Leaves out what is not set, so an empty filter is not sent as an empty value. */
export function params(
  values: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== '') {
      result[key] = value;
    }
  }
  return result;
}
