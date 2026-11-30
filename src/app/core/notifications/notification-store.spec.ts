import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../auth/auth-session';
import { problemDetailInterceptor } from '../interceptors/problem-detail.interceptor';
import { NOTIFICATION_POLL_MS, NotificationStore } from './notification-store';

const URL = '/api/v1/notifications/unread-count';

describe('NotificationStore', () => {
  let store: NotificationStore;
  let controller: HttpTestingController;
  const authenticated = signal(false);

  function setUp(): void {
    authenticated.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { isAuthenticated: authenticated } },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    store = TestBed.inject(NotificationStore);
    TestBed.tick();
  }

  function signIn(unread = 0): void {
    authenticated.set(true);
    TestBed.tick();
    controller.expectOne(URL).flush({ unread });
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    controller.verify();
  });

  describe('loading', () => {
    beforeEach(setUp);

    it('does nothing for a visitor: no request, nothing unread', () => {
      expect(store.unread()).toBe(0);
    });

    it('asks once the person is signed in', () => {
      signIn(5);

      expect(store.unread()).toBe(5);
    });

    it('forgets the number when the person signs out', () => {
      signIn(5);

      authenticated.set(false);
      TestBed.tick();

      expect(store.unread()).toBe(0);
    });

    it('keeps the number as it was when a request fails', () => {
      signIn(4);

      store.refresh();
      controller
        .expectOne(URL)
        .flush(
          { title: 'x', status: 500, detail: 'x' },
          { status: 500, statusText: 'Server Error' },
        );

      expect(store.unread()).toBe(4);
    });

    it('follows what the person just did: a number from an answer, or a step up or down', () => {
      signIn(4);

      store.set(1);
      expect(store.unread()).toBe(1);
      store.change(-1);
      expect(store.unread()).toBe(0);
      store.change(-1);
      expect(store.unread()).toBe(0); // never below zero
      store.change(3);
      expect(store.unread()).toBe(3);
      store.set(-7);
      expect(store.unread()).toBe(0);
    });

    it('ignores what a signed-out person did, and does not ask for them', () => {
      store.set(9);
      store.change(2);
      store.refresh();

      expect(store.unread()).toBe(0);
      controller.expectNone(URL);
    });
  });

  describe('keeping up', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      setUp();
    });

    it('asks again every half minute while the person is signed in', () => {
      signIn(1);

      vi.advanceTimersByTime(NOTIFICATION_POLL_MS);
      controller.expectOne(URL).flush({ unread: 2 });
      expect(store.unread()).toBe(2);

      vi.advanceTimersByTime(NOTIFICATION_POLL_MS);
      controller.expectOne(URL).flush({ unread: 0 });
      expect(store.unread()).toBe(0);
    });

    it('does not ask for a visitor', () => {
      vi.advanceTimersByTime(NOTIFICATION_POLL_MS * 3);

      controller.expectNone(URL);
    });

    it('does not ask while the tab is in the background, and asks as soon as it is back', () => {
      signIn(1);
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

      vi.advanceTimersByTime(NOTIFICATION_POLL_MS * 2);
      controller.expectNone(URL);

      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      controller.expectOne(URL).flush({ unread: 6 });
      expect(store.unread()).toBe(6);
    });

    it('waits for an answer before asking again (one question at a time)', () => {
      signIn(1);

      vi.advanceTimersByTime(NOTIFICATION_POLL_MS);
      const first = controller.expectOne(URL);
      vi.advanceTimersByTime(NOTIFICATION_POLL_MS);
      controller.expectNone(URL);

      first.flush({ unread: 3 });
    });
  });
});
