import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { AuditLogEntry, AuditLogQuery } from '../models/admin';
import { Page } from '../models/page';

/**
 * Everything under `/api/v1/admin`, for administrators. HTTP only: nothing is kept here. The server refuses every one of these calls
 * to anybody who is not an administrator; hiding the pages from other people is a convenience.
 */
@Service()
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/admin`;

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
