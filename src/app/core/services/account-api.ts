import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';

/** Body of `POST /api/v1/users/me/delete`. */
export interface DeleteAccountRequest {
  /** Sent as typed (never trimmed). */
  readonly currentPassword: string;
  /** Six digits from the authenticator app, or an unused recovery code; only needed when two-step sign-in is on. */
  readonly code: string | null;
}

/** The signed-in person's own data (`/users/me/export` and `/users/me/delete`). Every call needs an access token; nothing is cached. */
@Service()
export class AccountApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/users/me`;

  /**
   * Everything held about the account, as the JSON document the server builds. Fails with 429 after 5 copies in an hour. It is asked for as
   * JSON (not as a file) so that an error arrives as an ordinary problem document; the page turns the result into a download.
   */
  exportData(): Observable<unknown> {
    return this.http.get<unknown>(`${this.baseUrl}/export`);
  }

  /**
   * Deletes the account for good. Fails with 400 and a field error on `currentPassword` or `code`, 422 for an administrator's account
   * (another administrator must remove the role first), 429 when tried too often.
   */
  deleteAccount(request: DeleteAccountRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/delete`, request);
  }
}
