import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthSession } from '../auth/auth-session';
import { API_BASE_URL } from '../config/api-config';
import { ApiError } from '../models/api-error';
import { Toasts } from '../notifications/toasts';

/** Where an administrator is sent when the server says two-step sign-in must be turned on first. */
const TWO_STEP_SETUP_PATH = '/profile/security';

/** Calls that are identified by credentials or by the refresh cookie instead of an access token. Matched exactly: `/auth/logout-all` is not one of them. */
const TOKENLESS_AUTH_PATHS = [
  '/auth/register',
  '/auth/login',
  '/auth/login/two-step',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
];

/**
 * Adds the access token to calls to our own API and renews it when it has expired.
 *
 * When a call fails with 401 the token is probably out of date (it lives only 15 minutes), so the interceptor gets a new
 * one with the refresh cookie and repeats the call once. If the renewal fails too, the person is signed out and the
 * original 401 reaches the caller. The sign-in, registration, refresh, sign-out, forgot-password and reset-password calls never carry a token and are
 * never retried: credentials or the refresh cookie identify the caller there. `/auth/logout-all` is not among them, it
 * is a protected call like any other and needs the access token.
 *
 * An administrator whose account has no two-step sign-in yet is answered `TWO_STEP_REQUIRED` by every admin call: they are taken to the
 * page where it is set up, once, with a message.
 *
 * Must come before `problemDetailInterceptor` in the list, so that it sees failures already converted to `ApiError`.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const apiBase = inject(API_BASE_URL);
  const session = inject(AuthSession);
  const router = inject(Router);
  const toasts = inject(Toasts);

  const tokenless = TOKENLESS_AUTH_PATHS.some((path) => request.url === `${apiBase}${path}`);
  if (!request.url.startsWith(`${apiBase}/`) || tokenless) {
    return next(request);
  }

  const send = (token: string | null) =>
    next(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request);

  const token = session.accessToken();
  return send(token).pipe(
    catchError((error: unknown) => {
      // Without a token there is nothing to renew: the caller was never signed in.
      if (token !== null && error instanceof ApiError && error.isUnauthorized) {
        return session.refresh().pipe(switchMap((fresh) => send(fresh)));
      }
      if (
        error instanceof ApiError &&
        error.code === 'TWO_STEP_REQUIRED' &&
        !router.url.startsWith(TWO_STEP_SETUP_PATH)
      ) {
        toasts.info(error.message);
        void router.navigateByUrl(TWO_STEP_SETUP_PATH);
      }
      return throwError(() => error);
    }),
  );
};
