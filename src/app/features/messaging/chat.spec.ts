import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { Conversation, Message } from '../../core/models/messaging';
import { summary } from '../../testing/listing-fixtures';
import { CONVERSATION_ID, conversation, message } from '../../testing/messaging-fixtures';
import { Chat, MAX_MESSAGE_LENGTH, POLL_INTERVAL_MS } from './chat';

const conversationUrl = `/api/v1/conversations/${CONVERSATION_ID}`;
const messagesUrl = `${conversationUrl}/messages`;

const mine = (id: string, body: string, overrides: Partial<Message> = {}): Message =>
  message({ id, body, mine: true, senderId: 'me', ...overrides });
const SEEN = '2026-11-21T09:31:00Z';
/** From the other person and already read by the reader, so a test is not about marking it as read unless it says so. */
const theirs = (id: string, body: string, overrides: Partial<Message> = {}): Message =>
  message({ id, body, mine: false, readAt: SEEN, ...overrides });
/** From the other person and not yet read by the reader. */
const unreadFromThem = (id: string, body: string): Message => theirs(id, body, { readAt: null });

describe('Chat', () => {
  let fixture: ComponentFixture<Chat>;
  let controller: HttpTestingController;
  let root: HTMLElement;
  let unread: { apply: ReturnType<typeof vi.fn> };
  let notifications: { refresh: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    unread = { apply: vi.fn() };
    notifications = { refresh: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [Chat],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: UnreadStore, useValue: unread },
        { provide: NotificationStore, useValue: notifications },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    controller.verify();
  });

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const textarea = () => root.querySelector<HTMLTextAreaElement>('textarea');
  const sendButton = () => root.querySelector<HTMLButtonElement>('button[type="submit"]');
  const bubbles = () => Array.from(root.querySelectorAll('ol > li')).map((li) => text(li));
  const bodies = () =>
    Array.from(root.querySelectorAll('ol > li p.whitespace-pre-wrap')).map((p) => text(p));
  const button = (label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(label),
    );

  /** Creates the chat and answers the two requests it makes at once. */
  function open(
    chat: Conversation = conversation(),
    messages: readonly Message[] = [],
    hasMore = false,
  ): void {
    fixture = TestBed.createComponent(Chat);
    root = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('id', CONVERSATION_ID);
    fixture.detectChanges();
    controller.expectOne(conversationUrl).flush(chat);
    controller.expectOne(messagesUrl).flush({ content: messages, hasMore });
    fixture.detectChanges();
  }

  function type(value: string): void {
    const box = textarea();
    if (!box) {
      throw new Error('no text box');
    }
    box.value = value;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    textarea()?.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  function submit(): void {
    sendButton()?.click();
    fixture.detectChanges();
  }

  const problem = (status: number, detail: string, code: string, errors?: unknown) => ({
    body: { title: 'Problem', status, detail, code, errors },
    init: { status, statusText: 'Problem' },
  });

  // --- what the person sees ------------------------------------------------------------------------------------------------

  describe('opening a conversation', () => {
    it('shows placeholders while it loads', () => {
      fixture = TestBed.createComponent(Chat);
      root = fixture.nativeElement as HTMLElement;
      fixture.componentRef.setInput('id', CONVERSATION_ID);
      fixture.detectChanges();

      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      controller.expectOne(conversationUrl).flush(conversation());
      controller.expectOne(messagesUrl).flush({ content: [], hasMore: false });
    });

    it('names the other person, links the ad with its price, and puts the name in the page title', () => {
      open(conversation({ listing: summary({ title: 'Red bike', price: 125000 }) }));

      expect(text(root.querySelector('h1'))).toBe('Sita Sharma');
      const ad = root.querySelector<HTMLAnchorElement>('header a');
      expect(ad?.textContent?.trim()).toBe('Red bike');
      expect(ad?.getAttribute('href')).toContain('/listings/');
      expect(text(root.querySelector('header'))).toContain('Rs. 1,25,000');
      expect(TestBed.inject(Title).getTitle()).toBe('Chat with Sita Sharma · ResaleMarket');
    });

    it('shows the photo of the ad, or a picture icon when it has none, as a decoration', () => {
      open(conversation({ listing: summary({ primaryImage: null }) }));
      expect(root.querySelector('header img')).toBeNull();
      expect(root.querySelector('header svg')).not.toBeNull();
      fixture.destroy();

      open(conversation());
      expect(root.querySelector('header img')?.getAttribute('alt')).toBe('');
      expect(root.querySelector('header svg')).toBeNull();
    });

    it('shows the messages oldest first, each saying who wrote it for a screen reader', () => {
      open(conversation(), [
        mine('m-1', 'Is it still available?'),
        theirs('m-2', 'Yes, come and see it.'),
      ]);

      expect(bodies()).toEqual(['Is it still available?', 'Yes, come and see it.']);
      expect(bubbles()[0]).toContain('You wrote:');
      expect(bubbles()[1]).toContain('Sita Sharma wrote:');
      expect(root.querySelector('ol > li:first-child')?.classList.contains('justify-end')).toBe(
        true,
      );
      expect(root.querySelector('ol > li:last-child')?.classList.contains('justify-end')).toBe(
        false,
      );
    });

    it('keeps the hidden author labels inside the scrolling thread, so a long conversation does not make the page itself long', () => {
      open(conversation(), [theirs('m-1', 'Hello'), mine('m-2', 'Hi')]);

      const log = root.querySelector('[role="log"]');
      // The labels are absolutely positioned (that is what hides them): only a positioned scrolling parent contains and clips them.
      expect(log?.classList.contains('relative')).toBe(true);
      expect(log?.classList.contains('overflow-y-auto')).toBe(true);
      expect(log?.querySelectorAll('.sr-only').length).toBeGreaterThan(0);
    });

    it('announces new messages politely and can be scrolled with the keyboard', () => {
      open(conversation(), [theirs('m-1', 'Hello')]);

      const log = root.querySelector('[role="log"]');
      expect(log?.getAttribute('aria-live')).toBe('polite');
      expect(log?.getAttribute('aria-label')).toBe('Messages with Sita Sharma');
      expect(log?.getAttribute('tabindex')).toBe('0');
    });

    it('shows a message as the plain text it is, keeping line breaks and never reading markup', () => {
      open(conversation(), [
        theirs('m-1', '<b>hello</b> <img src=x onerror=alert(1)>\nsecond line'),
      ]);

      const paragraph = root.querySelector('ol p.whitespace-pre-wrap');
      expect(paragraph?.textContent).toBe('<b>hello</b> <img src=x onerror=alert(1)>\nsecond line');
      expect(paragraph?.querySelector('b, img')).toBeNull();
    });

    it('invites the person to start when nobody has written yet', () => {
      open(conversation({ lastMessage: null }), []);

      expect(text(root)).toContain('No messages yet. Say hello and ask about the ad.');
    });

    it('marks a sold ad and says plainly that an ad that was taken down is gone', () => {
      open(
        conversation({
          listingAvailable: false,
          listing: summary({ status: 'SOLD' }),
        }),
        [],
      );
      expect(text(root.querySelector('header .badge-danger'))).toBe('Sold');
      fixture.destroy();

      open(conversation({ listingAvailable: false, listing: null }), []);
      expect(text(root.querySelector('header'))).toContain('This ad is no longer available.');
      expect(root.querySelector('header a')).toBeNull();
    });

    it('keeps a conversation readable when the other account is gone, and offers no box to write in', () => {
      open(conversation({ otherMember: { id: 'u-3', displayName: null, active: false } }), [
        theirs('m-1', 'See you tomorrow'),
      ]);

      expect(text(root.querySelector('h1'))).toBe('Former member');
      expect(bodies()).toEqual(['See you tomorrow']);
      expect(textarea()).toBeNull();
      expect(text(root.querySelector('[role="status"]:not(.min-h-6)'))).toContain(
        'This member can no longer receive messages.',
      );
    });

    it('says the conversation was not found, for one that does not exist or belongs to somebody else', () => {
      fixture = TestBed.createComponent(Chat);
      root = fixture.nativeElement as HTMLElement;
      fixture.componentRef.setInput('id', CONVERSATION_ID);
      fixture.detectChanges();
      const failure = problem(404, 'Conversation not found.', 'NOT_FOUND');
      controller.expectOne(conversationUrl).flush(failure.body, failure.init);
      // The page needs both answers: when one fails the other request is cancelled, not left running.
      expect(controller.expectOne(messagesUrl).cancelled).toBe(true);
      fixture.detectChanges();

      expect(text(root.querySelector('h1'))).toBe('Conversation not found');
      expect(root.querySelector('a[href="/messages"].btn')).not.toBeNull();
    });

    it('shows other failures with a way to try again', () => {
      fixture = TestBed.createComponent(Chat);
      root = fixture.nativeElement as HTMLElement;
      fixture.componentRef.setInput('id', CONVERSATION_ID);
      fixture.detectChanges();
      const failure = problem(500, 'Something went wrong. Please try again.', 'INTERNAL_ERROR');
      controller.expectOne(conversationUrl).flush(failure.body, failure.init);
      // The page needs both answers: when one fails the other request is cancelled, not left running.
      expect(controller.expectOne(messagesUrl).cancelled).toBe(true);
      fixture.detectChanges();

      expect(text(root.querySelector('[role="alert"]'))).toContain('Something went wrong');
      root.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
      fixture.detectChanges();
      controller.expectOne(conversationUrl).flush(conversation());
      controller
        .expectOne(messagesUrl)
        .flush({ content: [theirs('m-1', 'Hello')], hasMore: false });
      fixture.detectChanges();

      expect(bodies()).toEqual(['Hello']);
    });
  });

  // --- older messages ------------------------------------------------------------------------------------------------------

  describe('older messages', () => {
    it('offers them only when there are some', () => {
      open(conversation(), [theirs('m-1', 'Hello')], false);
      expect(button('Load older messages')).toBeUndefined();
      fixture.destroy();

      open(conversation(), [theirs('m-1', 'Hello')], true);
      expect(button('Load older messages')).toBeDefined();
    });

    it('loads the ones before the oldest on screen and puts them above, in order', () => {
      open(conversation(), [theirs('m-3', 'third'), mine('m-4', 'fourth')], true);

      button('Load older messages')?.click();
      fixture.detectChanges();
      expect(button('Loading')?.disabled).toBe(true);
      controller
        .expectOne(`${messagesUrl}?before=m-3`)
        .flush({ content: [theirs('m-1', 'first'), mine('m-2', 'second')], hasMore: false });
      fixture.detectChanges();

      expect(bodies()).toEqual(['first', 'second', 'third', 'fourth']);
      expect(button('Load older messages')).toBeUndefined();
    });

    it('keeps the button when there are still older ones, and says why when loading failed', () => {
      open(conversation(), [theirs('m-5', 'fifth')], true);

      button('Load older messages')?.click();
      const failure = problem(500, 'Something went wrong. Please try again.', 'INTERNAL_ERROR');
      controller.expectOne(`${messagesUrl}?before=m-5`).flush(failure.body, failure.init);
      fixture.detectChanges();

      expect(button('Load older messages')?.disabled).toBe(false);
      expect(bodies()).toEqual(['fifth']);
    });
  });

  // --- writing -------------------------------------------------------------------------------------------------------------

  describe('sending a message', () => {
    beforeEach(() => open(conversation(), [theirs('m-1', 'Yes, come and see it.')]));

    it('has a labelled box and says how Enter works', () => {
      expect(root.querySelector('label[for="chat-body"]')?.textContent).toContain('Your message');
      expect(textarea()?.id).toBe('chat-body');
      expect(text(root.querySelector('#chat-hint'))).toContain('Enter sends, Shift+Enter');
      expect(textarea()?.getAttribute('aria-describedby')).toContain('chat-hint');
    });

    it('sends the text, shows it at once at the bottom and empties the box', () => {
      type('Is the price negotiable?');
      submit();

      const call = controller.expectOne(messagesUrl);
      expect(call.request.method).toBe('POST');
      expect(call.request.body).toEqual({ body: 'Is the price negotiable?' });
      expect(sendButton()?.disabled).toBe(true);
      expect(text(sendButton())).toBe('Sending…');
      call.flush(mine('m-2', 'Is the price negotiable?'), { status: 201, statusText: 'Created' });
      fixture.detectChanges();

      expect(bodies()).toEqual(['Yes, come and see it.', 'Is the price negotiable?']);
      expect(textarea()?.value).toBe('');
      expect(sendButton()?.disabled).toBe(false);
    });

    it('sends on Enter', () => {
      type('Hello');
      const event = press('Enter');

      expect(event.defaultPrevented).toBe(true);
      controller
        .expectOne(messagesUrl)
        .flush(mine('m-2', 'Hello'), { status: 201, statusText: 'Created' });
    });

    it('starts a new line on Shift+Enter instead of sending', () => {
      type('Hello');
      const event = press('Enter', { shiftKey: true });

      expect(event.defaultPrevented).toBe(false);
      controller.expectNone(messagesUrl);
    });

    it('leaves Enter to an input method that is still composing a character', () => {
      type('नमस्ते');
      const event = press('Enter', { isComposing: true });

      expect(event.defaultPrevented).toBe(false);
      controller.expectNone(messagesUrl);
    });

    it('sends once however often the button is pressed', () => {
      type('Hello');
      submit();
      submit();
      press('Enter');

      controller
        .expectOne(messagesUrl)
        .flush(mine('m-2', 'Hello'), { status: 201, statusText: 'Created' });
    });

    it('does not send an empty message, or one of only spaces and line breaks, and says so', () => {
      submit();
      expect(text(root.querySelector('#chat-body-error'))).toBe('Write a message first.');
      expect(textarea()?.getAttribute('aria-invalid')).toBe('true');

      type('   \n  ');
      submit();
      expect(text(root.querySelector('#chat-body-error'))).toBe('Write a message first.');
      controller.expectNone(messagesUrl);
    });

    it('does not send more characters than the server accepts, counting an emoji once', () => {
      type('a'.repeat(MAX_MESSAGE_LENGTH + 1));
      submit();
      expect(text(root.querySelector('#chat-body-error'))).toBe(
        `Use at most ${MAX_MESSAGE_LENGTH} characters.`,
      );
      controller.expectNone(messagesUrl);

      type('\u{1F600}'.repeat(MAX_MESSAGE_LENGTH)); // 4 000 UTF-16 units, 2 000 characters
      submit();
      controller
        .expectOne(messagesUrl)
        .flush(mine('m-2', 'ok'), { status: 201, statusText: 'Created' });
    });

    it('counts the characters as they are typed', () => {
      type('  Hello  ');

      expect(text(root.querySelector('#chat-hint'))).toContain('5 of 2000 characters');
    });

    it('does not show the same message twice when a check for new ones returns it too', () => {
      type('Hello');
      submit();
      const answer = mine('m-2', 'Hello');
      controller.expectOne(messagesUrl).flush(answer, { status: 201, statusText: 'Created' });
      fixture.detectChanges();

      expect(bodies().filter((body) => body === 'Hello')).toHaveLength(1);
    });
  });

  describe('when a message is refused', () => {
    beforeEach(() => open(conversation(), [theirs('m-1', 'Hi')]));

    function sendAndFail(body: object, init: { status: number; statusText: string }): void {
      type('Hello again');
      submit();
      controller.expectOne(messagesUrl).flush(body, init);
      fixture.detectChanges();
    }

    it('shows what the server says is wrong with the text next to the box, and keeps the text', () => {
      const failure = problem(400, 'One or more fields are invalid.', 'VALIDATION_FAILED', [
        { field: 'body', message: 'Your message has characters that cannot be sent.' },
      ]);
      sendAndFail(failure.body, failure.init);

      expect(text(root.querySelector('#chat-body-error'))).toBe(
        'Your message has characters that cannot be sent.',
      );
      expect(textarea()?.value).toBe('Hello again');
      expect(sendButton()?.disabled).toBe(false);
    });

    it('says plainly that the same text was just sent, next to the box', () => {
      const failure = problem(
        409,
        'You just sent this message. Wait a little before sending it again.',
        'CONFLICT',
      );
      sendAndFail(failure.body, failure.init);

      expect(text(root.querySelector('#chat-body-error'))).toBe(
        'You just sent this message. Wait a little before sending it again.',
      );
      expect(textarea()?.value).toBe('Hello again');
    });

    it('reports a limit as an alert and keeps the text so it can be sent later', () => {
      const failure = problem(
        429,
        'Too many requests. Try again in 4 minutes.',
        'TOO_MANY_REQUESTS',
      );
      sendAndFail(failure.body, failure.init);

      expect(text(root.querySelector('[role="alert"]'))).toContain('Too many requests');
      expect(textarea()?.value).toBe('Hello again');
      expect(bodies()).toEqual(['Hi']);
    });

    it('reports a failure to reach the server as an alert and keeps the text', () => {
      type('Hello again');
      submit();
      controller.expectOne(messagesUrl).error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(root.querySelector('[role="alert"]')).not.toBeNull();
      expect(textarea()?.value).toBe('Hello again');
    });

    it('replaces the box with an explanation when the other account has been suspended', () => {
      const failure = problem(
        422,
        'This member can no longer receive messages.',
        'BUSINESS_RULE_VIOLATION',
      );
      sendAndFail(failure.body, failure.init);

      expect(textarea()).toBeNull();
      expect(text(root)).toContain('This member can no longer receive messages.');
      expect(bodies()).toEqual(['Hi']);
    });

    it('shows "not found" when the conversation has disappeared', () => {
      const failure = problem(404, 'Conversation not found.', 'NOT_FOUND');
      sendAndFail(failure.body, failure.init);

      expect(text(root.querySelector('h1'))).toBe('Conversation not found');
    });
  });

  // --- while it is open ----------------------------------------------------------------------------------------------------

  describe('while the chat is open', () => {
    beforeEach(() => vi.useFakeTimers());

    const beat = () => vi.advanceTimersByTime(POLL_INTERVAL_MS);

    it('asks every few seconds for what came after the newest message and adds it', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      beat();
      controller
        .expectOne(`${messagesUrl}?after=m-1`)
        .flush({ content: [theirs('m-2', 'second')], hasMore: false });
      fixture.detectChanges();
      expect(bodies()).toEqual(['first', 'second']);

      beat();
      controller.expectOne(`${messagesUrl}?after=m-2`).flush({ content: [], hasMore: false });
      fixture.detectChanges();
      expect(bodies()).toEqual(['first', 'second']);
    });

    it('asks again at once while more is waiting', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      beat();
      controller
        .expectOne(`${messagesUrl}?after=m-1`)
        .flush({ content: [theirs('m-2', 'second')], hasMore: true });
      controller
        .expectOne(`${messagesUrl}?after=m-2`)
        .flush({ content: [theirs('m-3', 'third')], hasMore: false });
      fixture.detectChanges();

      expect(bodies()).toEqual(['first', 'second', 'third']);
    });

    it('starts from the newest messages when the conversation was empty', () => {
      open(conversation({ lastMessage: null }), []);

      beat();
      controller
        .expectOne(messagesUrl)
        .flush({ content: [theirs('m-1', 'Hello, is it available?')], hasMore: false });
      fixture.detectChanges();

      expect(bodies()).toEqual(['Hello, is it available?']);
    });

    it('does not ask again while the last question is still unanswered', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      beat();
      const pending = controller.expectOne(`${messagesUrl}?after=m-1`);
      beat();
      beat();
      controller.expectNone(`${messagesUrl}?after=m-1`);
      pending.flush({ content: [], hasMore: false });
    });

    it('does not ask while the tab is in the background', () => {
      open(conversation(), [theirs('m-1', 'first')]);
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

      beat();
      controller.expectNone(`${messagesUrl}?after=m-1`);

      hidden.mockReturnValue(false);
      beat();
      controller.expectOne(`${messagesUrl}?after=m-1`).flush({ content: [], hasMore: false });
    });

    it('says it cannot refresh, quietly, and clears the note when it works again', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      beat();
      controller.expectOne(`${messagesUrl}?after=m-1`).error(new ProgressEvent('error'));
      fixture.detectChanges();
      expect(text(root.querySelector('.min-h-6'))).toContain('Cannot refresh right now.');
      expect(root.querySelector('[role="alert"]')).toBeNull();
      expect(bodies()).toEqual(['first']);

      beat();
      controller.expectOne(`${messagesUrl}?after=m-1`).flush({ content: [], hasMore: false });
      fixture.detectChanges();
      expect(text(root.querySelector('.min-h-6'))).toBe('');
    });

    it('stops asking when the page is left', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      fixture.destroy();
      beat();

      controller.expectNone(`${messagesUrl}?after=m-1`);
    });

    it('offers a button instead of moving the page when new messages arrive while the reader is further up', () => {
      open(conversation(), [theirs('m-1', 'first')]);
      const thread = root.querySelector<HTMLElement>('[role="log"]') as HTMLElement;
      Object.defineProperty(thread, 'scrollHeight', { value: 1000, configurable: true });
      Object.defineProperty(thread, 'clientHeight', { value: 300, configurable: true });
      thread.scrollTop = 0;

      beat();
      controller
        .expectOne(`${messagesUrl}?after=m-1`)
        .flush({ content: [theirs('m-2', 'second')], hasMore: false });
      fixture.detectChanges();

      expect(thread.scrollTop).toBe(0);
      expect(button('New messages')).toBeDefined();
      button('New messages')?.click();
      fixture.detectChanges();
      expect(button('New messages')).toBeUndefined();
    });

    it('does not offer the button when the reader is at the bottom', () => {
      open(conversation(), [theirs('m-1', 'first')]);

      beat();
      controller
        .expectOne(`${messagesUrl}?after=m-1`)
        .flush({ content: [theirs('m-2', 'second')], hasMore: false });
      fixture.detectChanges();

      expect(button('New messages')).toBeUndefined();
    });
  });

  // --- what has been read --------------------------------------------------------------------------------------------------

  describe('marking what the other person wrote as read', () => {
    const readUrl = `${conversationUrl}/read`;
    const totals = { unreadMessages: 3, unreadConversations: 1 };

    it('does so when the conversation is opened with something unread, and updates the number beside the icon', () => {
      open(conversation({ unreadCount: 2 }), [
        unreadFromThem('m-1', 'a'),
        unreadFromThem('m-2', 'b'),
      ]);

      const call = controller.expectOne(readUrl);
      expect(call.request.method).toBe('PATCH');
      call.flush(totals);

      expect(unread.apply).toHaveBeenCalledWith(totals);
      expect(notifications.refresh).toHaveBeenCalledTimes(1); // the conversation's "new message" notification was marked read on the server too
    });

    it('does nothing when everything was already read', () => {
      open(conversation(), [theirs('m-1', 'a'), mine('m-2', 'b')]);

      controller.expectNone(readUrl);
      expect(unread.apply).not.toHaveBeenCalled();
      expect(notifications.refresh).not.toHaveBeenCalled();
    });

    it("does nothing for the reader's own messages that the other person has not read", () => {
      open(conversation(), [mine('m-1', 'Is it available?', { readAt: null })]);

      controller.expectNone(readUrl);
    });

    it('waits while the tab is in the background, and does it as soon as the tab is back', () => {
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      open(conversation({ unreadCount: 1 }), [unreadFromThem('m-1', 'a')]);
      controller.expectNone(readUrl);

      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));

      controller.expectOne(readUrl).flush(totals);
      expect(unread.apply).toHaveBeenCalledWith(totals);
    });

    it('asks once, not again on every return to the tab', () => {
      open(conversation({ unreadCount: 1 }), [unreadFromThem('m-1', 'a')]);
      controller.expectOne(readUrl).flush(totals);

      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));

      controller.expectNone(readUrl);
    });

    describe('while the chat is open', () => {
      beforeEach(() => vi.useFakeTimers());

      const beat = () => vi.advanceTimersByTime(POLL_INTERVAL_MS);

      it('does so again for a message that arrives', () => {
        open(conversation(), [theirs('m-1', 'first')]);

        beat();
        controller
          .expectOne(`${messagesUrl}?after=m-1`)
          .flush({ content: [unreadFromThem('m-2', 'second')], hasMore: false });
        controller.expectOne(readUrl).flush(totals);

        expect(unread.apply).toHaveBeenCalledWith(totals);
      });

      it('does not for a message the reader wrote elsewhere, such as in another tab', () => {
        open(conversation(), [theirs('m-1', 'first')]);

        beat();
        controller
          .expectOne(`${messagesUrl}?after=m-1`)
          .flush({ content: [mine('m-2', 'from my other tab', { readAt: null })], hasMore: false });

        controller.expectNone(readUrl);
      });

      it('tries again at the next check after a failure', () => {
        open(conversation({ unreadCount: 1 }), [unreadFromThem('m-1', 'a')]);
        controller
          .expectOne(readUrl)
          .flush(
            { title: 'x', status: 500, detail: 'x' },
            { status: 500, statusText: 'Server Error' },
          );

        beat();
        controller.expectOne(`${messagesUrl}?after=m-1`).flush({ content: [], hasMore: false });
        controller.expectOne(readUrl).flush(totals);

        expect(unread.apply).toHaveBeenCalledWith(totals);
      });
    });
  });
});
