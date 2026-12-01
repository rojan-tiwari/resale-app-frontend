import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import {
  AdminCategory,
  AdminListing,
  CategoryDraft,
  AdminReport,
  AdminReportQuery,
  ReportDecision,
  AdminListingQuery,
  AdminUser,
  AdminUserQuery,
  AuditLogEntry,
  AuditLogQuery,
} from '../models/admin';
import { AdminDashboard } from '../models/dashboard';
import { Page } from '../models/page';

/**
 * Everything under `/api/v1/admin`, for administrators. HTTP only: nothing is kept here. The server refuses every one of these calls
 * to anybody who is not an administrator; hiding the pages from other people is a convenience.
 */
@Service()
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/admin`;

  // ------------------------------------------------------------------------------------------------------------ overview

  /** Accounts, listings, reports and messages, the last 14 days day by day, the categories with the most ads, and the latest actions. */
  dashboard(): Observable<AdminDashboard> {
    return this.http.get<AdminDashboard>(`${this.baseUrl}/dashboard`);
  }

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

  /**
   * Makes an active member an administrator. 404 for an unknown account, 409 when it is an administrator already, 422 for a suspended or deleted one.
   * The person gets the role in their token at its next renewal (within 15 minutes), but the administration area lets them in at once.
   */
  grantAdmin(id: string): Observable<AdminUser> {
    return this.http.post<AdminUser>(
      `${this.baseUrl}/users/${encodeURIComponent(id)}/grant-admin`,
      null,
    );
  }

  /**
   * Takes the role from another administrator, effective on their very next request. 404 for an unknown account, 409 when it is not an administrator,
   * 422 for the caller's own account (so the last administrator can never be removed), 403 when the caller lost the role in the meantime.
   */
  revokeAdmin(id: string): Observable<AdminUser> {
    return this.http.post<AdminUser>(
      `${this.baseUrl}/users/${encodeURIComponent(id)}/revoke-admin`,
      null,
    );
  }

  /**
   * Removes the two-step sign-in of an account whose owner lost both the phone and the recovery codes: they sign in with the password alone and can set
   * it up again. 404 for an unknown account, 409 when it does not use two-step, 422 for the caller's own account.
   */
  resetTwoStep(id: string): Observable<AdminUser> {
    return this.http.post<AdminUser>(
      `${this.baseUrl}/users/${encodeURIComponent(id)}/reset-two-step`,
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

  // --------------------------------------------------------------------------------------------------------- categories

  /** The whole tree, hidden categories included, each with how many live listings it holds. */
  categories(): Observable<AdminCategory[]> {
    return this.http.get<AdminCategory[]>(`${this.baseUrl}/categories`);
  }

  /** Adds a category or, with `parentId`, a subcategory. 409 when a sibling has the name, 400 for a taken address or a parent that cannot have children. */
  createCategory(draft: CategoryDraft): Observable<AdminCategory> {
    return this.http.post<AdminCategory>(`${this.baseUrl}/categories`, draft);
  }

  /** Edits name, address, icon, description and position. A category never changes parent (400 if asked to). */
  updateCategory(id: number, draft: CategoryDraft): Observable<AdminCategory> {
    return this.http.put<AdminCategory>(`${this.baseUrl}/categories/${id}`, draft);
  }

  /** Hides a category from the pickers and public pages, or shows it again. 422 for a subcategory whose top-level category is hidden. */
  setCategoryActive(id: number, active: boolean): Observable<AdminCategory> {
    return this.http.patch<AdminCategory>(`${this.baseUrl}/categories/${id}/active`, { active });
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
