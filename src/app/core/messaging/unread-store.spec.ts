import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../auth/auth-session';
import { problemDetailInterceptor } from '../interceptors/problem-detail.interceptor';
import { UNREAD_POLL_MS, UnreadStore } from './unread-store';

const URL = '/api/v1/conversations/unread-count';
const counts = (unreadConversations: number, unreadMessages = unreadConversations) => ({
  unreadMessages,
  unreadConversations,
});

describe('UnreadStore', () => {
  let store: UnreadStore;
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
    store = TestBed.inject(UnreadStore);
    TestBed.tick();
  }

  /** Signs in and answers the first request for the number. */
  function signIn(answer = counts(0)): void {
    authenticated.set(true);
    TestBed.tick();
    controller.expectOne(URL).flush(answer);
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    controller.verify();
  });

  describe('loading', () => {
    beforeEach(setUp);

    it('does nothing for a visitor: no request, nothing unread', () => {
      expect(store.conversations()).toBe(0);
      expect(store.messages()).toBe(0);
    });

    it('asks once the person is signed in and keeps both numbers', () => {
      signIn(counts(2, 7));

      expect(store.conversations()).toBe(2);
      expect(store.messages()).toBe(7);
    });

    it('forgets the numbers when the person signs out', () => {
      signIn(counts(2, 7));

      authenticated.set(false);
      TestBed.tick();

      expect(store.conversations()).toBe(0);
      expect(store.messages()).toBe(0);
    });

    it('keeps the number as it was when a request fails', () => {
      signIn(counts(4));

      store.refresh();
      controller
        .expectOne(URL)
        .flush(
          { title: 'x', status: 500, detail: 'x' },
          { status: 500, statusText: 'Server Error' },
        );

      expect(store.conversations()).toBe(4);
    });

    it('takes the numbers from an answer that carries them, such as marking a chat as read', () => {
      signIn(counts(4, 9));

      store.apply(counts(3, 5));

      expect(store.conversations()).toBe(3);
      expect(store.messages()).toBe(5);
    });

    it('ignores such an answer for somebody who is signed out', () => {
      store.apply(counts(3, 5));

      expect(store.conversations()).toBe(0);
    });

    it('does not ask for a visitor, however it is called', () => {
      store.refresh();

      controller.expectNone(URL);
    });
  });

  describe('keeping up', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      setUp();
    });

    it('asks again every half minute while the person is signed in', () => {
      signIn(counts(1));

      vi.advanceTimersByTime(UNREAD_POLL_MS);
      controller.expectOne(URL).flush(counts(2));
      expect(store.conversations()).toBe(2);

      vi.advanceTimersByTime(UNREAD_POLL_MS);
      controller.expectOne(URL).flush(counts(0));
      expect(store.conversations()).toBe(0);
    });

    it('does not ask for a visitor', () => {
      vi.advanceTimersByTime(UNREAD_POLL_MS * 3);

      controller.expectNone(URL);
    });

    it('does not ask while the tab is in the background, and asks as soon as it is back', () => {
      signIn(counts(1));
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

      vi.advanceTimersByTime(UNREAD_POLL_MS * 2);
      controller.expectNone(URL);

      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      controller.expectOne(URL).flush(counts(5));
      expect(store.conversations()).toBe(5);
    });

    it('does not ask when the tab goes to the background', () => {
      signIn(counts(1));
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

      document.dispatchEvent(new Event('visibilitychange'));

      controller.expectNone(URL);
    });

    it('asks one question at a time', () => {
      signIn(counts(1));

      vi.advanceTimersByTime(UNREAD_POLL_MS);
      const pending = controller.expectOne(URL);
      vi.advanceTimersByTime(UNREAD_POLL_MS);
      controller.expectNone(URL);
      pending.flush(counts(2));
    });

    it('keeps going after a failed question', () => {
      signIn(counts(1));

      vi.advanceTimersByTime(UNREAD_POLL_MS);
      controller
        .expectOne(URL)
        .flush(
          { title: 'x', status: 500, detail: 'x' },
          { status: 500, statusText: 'Server Error' },
        );
      expect(store.conversations()).toBe(1);

      vi.advanceTimersByTime(UNREAD_POLL_MS);
      controller.expectOne(URL).flush(counts(3));
      expect(store.conversations()).toBe(3);
    });
  });
});
