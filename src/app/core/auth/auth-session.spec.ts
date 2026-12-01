import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailInterceptor } from '../interceptors/problem-detail.interceptor';
import { ApiError } from '../models/api-error';
import { AuthResponse } from '../models/auth';
import { User } from '../models/user';
import { AuthSession, LoginOutcome } from './auth-session';

const LOGIN_URL = '/api/v1/auth/login';
const REFRESH_URL = '/api/v1/auth/refresh';
const LOGOUT_URL = '/api/v1/auth/logout';

const sita: User = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  email: 'sita@example.com',
  displayName: 'Sita Sharma',
  phone: null,
  showPhone: false,
  bio: null,
  provinceId: null,
  districtId: null,
  municipalityId: null,
  createdAt: '2026-10-20T08:15:00Z',
  roles: ['ROLE_USER'],
};

const session = (accessToken: string): AuthResponse => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: 900,
  user: sita,
});

const expired = {
  body: {
    title: 'Unauthorized',
    status: 401,
    detail: 'Your session has expired. Please sign in again.',
    code: 'UNAUTHORIZED',
  },
  init: { status: 401, statusText: 'Unauthorized' },
};

describe('AuthSession', () => {
  let auth: AuthSession;
  let controller: HttpTestingController;

  beforeEach(() => {
    // Other specs (the place picker, the home page) keep a preference in web storage; this one asserts that signing in adds nothing to it, so it starts empty.
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthSession);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('starts without knowing who is signed in', () => {
    expect(auth.status()).toBe('unknown');
    expect(auth.user()).toBeNull();
    expect(auth.accessToken()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  describe('login', () => {
    it('posts the credentials and keeps the access token and the user in memory', () => {
      let outcome: LoginOutcome | undefined;
      auth
        .login({ email: 'sita@example.com', password: ' pass word ' })
        .subscribe((result) => (outcome = result));

      const request = controller.expectOne(LOGIN_URL);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ email: 'sita@example.com', password: ' pass word ' });
      request.flush(session('access-1'));

      expect(outcome).toEqual({ kind: 'signedIn', user: sita });
      expect(auth.status()).toBe('authenticated');
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.user()).toEqual(sita);
      expect(auth.accessToken()).toBe('access-1');
    });

    it('keeps no session when the account needs a code, and hands the challenge on', () => {
      let outcome: LoginOutcome | undefined;
      auth
        .login({ email: 'sita@example.com', password: 'correct horse' })
        .subscribe((o) => (outcome = o));

      controller
        .expectOne(LOGIN_URL)
        .flush({ twoStepRequired: true, challenge: 'the-challenge', expiresIn: 300 });

      expect(outcome).toEqual({ kind: 'twoStep', challenge: 'the-challenge' });
      expect(auth.status()).toBe('unknown');
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.accessToken()).toBeNull();
    });

    it('signs in once the code has been checked', () => {
      let user: User | undefined;
      auth.completeTwoStep('the-challenge', '123456').subscribe((u) => (user = u));

      const request = controller.expectOne('/api/v1/auth/login/two-step');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ challenge: 'the-challenge', code: '123456' });
      request.flush(session('access-2'));

      expect(user).toEqual(sita);
      expect(auth.status()).toBe('authenticated');
      expect(auth.accessToken()).toBe('access-2');
    });

    it('stays signed out and passes the error on when the code is wrong', () => {
      let caught: unknown;
      auth
        .completeTwoStep('the-challenge', '000000')
        .subscribe({ error: (e: unknown) => (caught = e) });

      controller.expectOne('/api/v1/auth/login/two-step').flush(
        {
          title: 'Bad Request',
          status: 400,
          detail: 'One or more fields are invalid.',
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'code', message: 'That code is not right.' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );

      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).fieldMessage('code')).toBe('That code is not right.');
      expect(auth.accessToken()).toBeNull();
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('changes nothing when the credentials are wrong, and passes the error on', () => {
      let caught: unknown;
      auth
        .login({ email: 'sita@example.com', password: 'wrong' })
        .subscribe({ error: (e: unknown) => (caught = e) });

      controller
        .expectOne(LOGIN_URL)
        .flush(
          { title: 'Unauthorized', status: 401, detail: 'Invalid email or password.' },
          expired.init,
        );

      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).message).toBe('Invalid email or password.');
      expect(auth.status()).toBe('unknown');
      expect(auth.accessToken()).toBeNull();
    });

    it('never writes the token to web storage or a cookie', () => {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('secret-access-token'));

      for (const storage of [localStorage, sessionStorage]) {
        expect(storage.length).toBe(0);
        expect(JSON.stringify(storage)).not.toContain('secret-access-token');
      }
      expect(document.cookie).not.toContain('secret-access-token');
    });
  });

  describe('restore', () => {
    it('asks the server once, with the custom header, and signs in when the cookie holds a session', () => {
      auth.restore();
      auth.restore();

      const request = controller.expectOne(REFRESH_URL);
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
      request.flush(session('restored'));

      expect(auth.status()).toBe('authenticated');
      expect(auth.user()).toEqual(sita);
      expect(auth.accessToken()).toBe('restored');
    });

    it('settles on anonymous when there is no session', () => {
      auth.restore();
      controller.expectOne(REFRESH_URL).flush(expired.body, expired.init);

      expect(auth.status()).toBe('anonymous');
      expect(auth.user()).toBeNull();
      expect(auth.accessToken()).toBeNull();
    });

    it('settles on anonymous when the server cannot be reached', () => {
      auth.restore();
      controller
        .expectOne(REFRESH_URL)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      expect(auth.status()).toBe('anonymous');
    });
  });

  describe('refresh', () => {
    function signIn(token = 'access-1'): void {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session(token));
    }

    it('shares one request between overlapping callers and gives each the new token', () => {
      signIn();
      const tokens: string[] = [];

      auth.refresh().subscribe((token) => tokens.push(token));
      auth.refresh().subscribe((token) => tokens.push(token));
      controller.expectOne(REFRESH_URL).flush(session('access-2'));

      expect(tokens).toEqual(['access-2', 'access-2']);
      expect(auth.accessToken()).toBe('access-2');
    });

    it('sends a new request once the previous one has finished', () => {
      signIn();

      auth.refresh().subscribe();
      controller.expectOne(REFRESH_URL).flush(session('access-2'));
      auth.refresh().subscribe();
      controller.expectOne(REFRESH_URL).flush(session('access-3'));

      expect(auth.accessToken()).toBe('access-3');
    });

    it('signs the person out when the session is over', () => {
      signIn();
      let caught: unknown;

      auth.refresh().subscribe({ error: (e: unknown) => (caught = e) });
      controller.expectOne(REFRESH_URL).flush(expired.body, expired.init);

      expect((caught as ApiError).isUnauthorized).toBe(true);
      expect(auth.status()).toBe('anonymous');
      expect(auth.user()).toBeNull();
      expect(auth.accessToken()).toBeNull();
    });

    it('keeps the session when the server merely cannot be reached', () => {
      signIn();

      auth.refresh().subscribe({ error: () => undefined });
      controller
        .expectOne(REFRESH_URL)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      expect(auth.status()).toBe('authenticated');
      expect(auth.accessToken()).toBe('access-1');
    });
  });

  describe('logout', () => {
    it('clears the session at once and tells the server', () => {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('access-1'));
      let finished = false;

      auth.logout().subscribe({ complete: () => (finished = true) });

      expect(auth.status()).toBe('anonymous');
      expect(auth.user()).toBeNull();
      expect(auth.accessToken()).toBeNull();
      const request = controller.expectOne(LOGOUT_URL);
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
      request.flush(null, { status: 204, statusText: 'No Content' });
      expect(finished).toBe(true);
    });

    it('ignores a failing server call', () => {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('access-1'));
      let failed = false;

      auth.logout().subscribe({ error: () => (failed = true) });
      controller
        .expectOne(LOGOUT_URL)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      expect(failed).toBe(false);
      expect(auth.status()).toBe('anonymous');
    });
  });

  describe('logoutAll', () => {
    const LOGOUT_ALL_URL = '/api/v1/auth/logout-all';

    beforeEach(() => {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('access-1'));
    });

    it('signs out only after the server has confirmed that every session ended', () => {
      let finished = false;
      auth.logoutAll().subscribe({ complete: () => (finished = true) });

      expect(auth.status()).toBe('authenticated');
      controller.expectOne(LOGOUT_ALL_URL).flush(null, { status: 204, statusText: 'No Content' });

      expect(finished).toBe(true);
      expect(auth.status()).toBe('anonymous');
      expect(auth.user()).toBeNull();
      expect(auth.accessToken()).toBeNull();
    });

    it('stays signed in and reports the error when the server could not be reached, because the other devices are not signed out', () => {
      let caught: unknown;
      auth.logoutAll().subscribe({ error: (e: unknown) => (caught = e) });

      controller
        .expectOne(LOGOUT_ALL_URL)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      expect((caught as ApiError).isNetworkError).toBe(true);
      expect(auth.status()).toBe('authenticated');
      expect(auth.accessToken()).toBe('access-1');
    });
  });

  describe('whenResolved', () => {
    it('waits for the answer, then emits, and starts the restore itself', () => {
      let resolved = false;
      auth.whenResolved().subscribe(() => (resolved = true));
      expect(resolved).toBe(false);

      controller.expectOne(REFRESH_URL).flush(expired.body, expired.init);

      expect(resolved).toBe(true);
    });

    it('emits immediately once the session is known', () => {
      auth.restore();
      controller.expectOne(REFRESH_URL).flush(session('access-1'));
      let resolved = false;

      auth.whenResolved().subscribe(() => (resolved = true));

      expect(resolved).toBe(true);
    });
  });

  describe('admin role', () => {
    const signIn = (user: User) => {
      auth.login({ email: user.email, password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush({ ...session('access-1'), user });
    };

    it('is false while nobody is signed in', () => {
      expect(auth.isAdmin()).toBe(false);
    });

    it('is false for an ordinary account', () => {
      signIn(sita);

      expect(auth.isAdmin()).toBe(false);
    });

    it('is true for an account that has the admin role', () => {
      signIn({ ...sita, roles: ['ROLE_ADMIN', 'ROLE_USER'] });

      expect(auth.isAdmin()).toBe(true);
    });
  });

  describe('updateUser', () => {
    it('replaces the signed-in account, so the header shows a new name at once', () => {
      auth.login({ email: 'sita@example.com', password: 'correct horse' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('access-1'));

      auth.updateUser({ ...sita, displayName: 'Sita S. Sharma' });

      expect(auth.user()?.displayName).toBe('Sita S. Sharma');
      expect(auth.isAuthenticated()).toBe(true);
    });

    it('ignores a late answer when nobody is signed in any more', () => {
      auth.updateUser(sita);

      expect(auth.user()).toBeNull();
      expect(auth.status()).toBe('unknown');
    });
  });

  describe('changePassword', () => {
    const CHANGE_URL = '/api/v1/users/me/password';
    const request = { currentPassword: 'old password', newPassword: 'a brand new password' };

    beforeEach(() => {
      auth.login({ email: 'sita@example.com', password: 'old password' }).subscribe();
      controller.expectOne(LOGIN_URL).flush(session('access-1'));
    });

    it('puts the passwords to the server as typed', () => {
      auth.changePassword(request).subscribe();

      const http = controller.expectOne(CHANGE_URL);
      expect(http.request.method).toBe('PUT');
      expect(http.request.body).toEqual(request);
      http.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('signs the screen out once the server has ended every session, this one included', () => {
      let done = false;
      auth.changePassword(request).subscribe(() => (done = true));
      controller.expectOne(CHANGE_URL).flush(null, { status: 204, statusText: 'No Content' });

      expect(done).toBe(true);
      expect(auth.status()).toBe('anonymous');
      expect(auth.user()).toBeNull();
      expect(auth.accessToken()).toBeNull();
    });

    it('keeps the session when the server refuses, and passes the field error on', () => {
      let caught: unknown;
      auth.changePassword(request).subscribe({ error: (e: unknown) => (caught = e) });
      controller.expectOne(CHANGE_URL).flush(
        {
          title: 'Bad Request',
          status: 400,
          detail: 'One or more fields are invalid.',
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'currentPassword', message: 'This is not your current password.' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );

      expect((caught as ApiError).fieldMessage('currentPassword')).toBe(
        'This is not your current password.',
      );
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.accessToken()).toBe('access-1');
    });
  });
});
