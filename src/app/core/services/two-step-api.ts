import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import {
  RecoveryCodes,
  TwoStepProtectedRequest,
  TwoStepSetup,
  TwoStepStatus,
} from '../models/two-step';

/** The signed-in person's two-step sign-in settings (`/users/me/two-step`). Every call needs an access token; nothing is cached. */
@Service()
export class TwoStepApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/users/me/two-step`;

  status(): Observable<TwoStepStatus> {
    return this.http.get<TwoStepStatus>(this.baseUrl);
  }

  /**
   * Starts the setup. Fails with 400 (field `currentPassword`) for a wrong password, 409 when it is on already, 429 when tried too often.
   * The secret protects nothing until `enable` has seen a right code.
   */
  setup(currentPassword: string): Observable<TwoStepSetup> {
    return this.http.post<TwoStepSetup>(`${this.baseUrl}/setup`, { currentPassword });
  }

  /** Puts it in force with a code from the app and returns the recovery codes, once. 400 (field `code`) for a wrong code. */
  enable(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(`${this.baseUrl}/enable`, { code });
  }

  /** Turns it off. Needs the password and a current code or an unused recovery code: 400 with the field that is wrong. */
  disable(request: TwoStepProtectedRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/disable`, request);
  }

  /** Makes new recovery codes (the old ones stop working) and returns them, once. */
  newRecoveryCodes(request: TwoStepProtectedRequest): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(`${this.baseUrl}/recovery-codes`, request);
  }
}
