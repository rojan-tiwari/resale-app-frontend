import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { pageOf, summary } from '../../testing/listing-fixtures';
import { conversation } from '../../testing/messaging-fixtures';
import { INBOX_REFRESH_MS, Inbox } from './inbox';

describe('Inbox', () => {
  let fixture: ComponentFixture<Inbox>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const list = (page = 0) => `/api/v1/conversations?page=${page}&size=20`;
  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = () => Array.from(root.querySelectorAll('ul > li'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Inbox],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Inbox);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  it('shows placeholders while the inbox loads', () => {
    expect(root.querySelector('h1')?.textContent).toContain('Messages');
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(list()).flush(pageOf([]));
  });

  it('invites the person to browse when there are no conversations', () => {
    controller.expectOne(list()).flush(pageOf([]));
    fixture.detectChanges();

    expect(root.textContent).toContain('No messages yet');
    expect(root.querySelector('a[href="/search"]')).not.toBeNull();
    expect(rows()).toHaveLength(0);
  });

  it('shows each conversation as a link to its chat with the person, the ad and the last message', () => {
    controller.expectOne(list()).flush(
      pageOf([
        conversation({ id: 'c-1' }),
        conversation({
          id: 'c-2',
          myRole: 'SELLER',
          otherMember: { id: 'u-2', displayName: 'Ram Thapa', active: true },
          listing: summary({ id: 'l-2', title: 'Red bike' }),
          lastMessage: { text: 'I can do 8,000.', mine: true, sentAt: '2026-11-21T09:31:00Z' },
        }),
      ]),
    );
    fixture.detectChanges();

    const [first, second] = rows();
    expect(first.querySelector('a')?.getAttribute('href')).toBe('/messages/c-1');
    expect(text(first.querySelector('h2'))).toBe('Sita Sharma');
    expect(text(first)).toContain('iPhone 13, 128 GB');
    expect(text(first)).toContain('Buying');
    expect(text(first)).toContain('Yes, come and see it.');
    expect(text(first)).not.toContain('You:');
    expect(second.querySelector('a')?.getAttribute('href')).toBe('/messages/c-2');
    expect(text(second.querySelector('h2'))).toBe('Ram Thapa');
    expect(text(second)).toContain('Selling');
    expect(text(second)).toContain('You: I can do 8,000.');
    expect(first.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-21T09:30:00Z');
    expect(first.querySelector('time')?.textContent?.trim()).not.toBe('');
  });

  it('shows the photo of the ad as a decoration, with the title in the text', () => {
    controller.expectOne(list()).flush(pageOf([conversation()]));
    fixture.detectChanges();

    const photo = root.querySelector('li img');
    expect(photo?.getAttribute('alt')).toBe('');
    expect(photo?.getAttribute('src')).toContain('/images/');
  });

  it('marks what is unread: a count, the words for a screen reader and a heavier message', () => {
    controller
      .expectOne(list())
      .flush(
        pageOf([
          conversation({ id: 'c-1', unreadCount: 3 }),
          conversation({ id: 'c-2', unreadCount: 0 }),
        ]),
      );
    fixture.detectChanges();

    const [unread, read] = rows();
    expect(text(unread.querySelector('.badge-brand'))).toBe('3');
    expect(unread.querySelector('.badge-brand')?.getAttribute('aria-hidden')).toBe('true');
    expect(text(unread.querySelector('.sr-only'))).toBe(', 3 unread messages');
    expect(unread.querySelector('.font-semibold.text-slate-900.truncate')).not.toBeNull();
    expect(read.querySelector('.badge-brand')).toBeNull();
    expect(text(read.querySelector('.sr-only'))).toBe('');
  });

  it('says "1 unread message" in the singular', () => {
    controller.expectOne(list()).flush(pageOf([conversation({ unreadCount: 1 })]));
    fixture.detectChanges();

    expect(text(root.querySelector('li .sr-only'))).toBe(', 1 unread message');
  });

  it('keeps a sold ad in the list and says it is sold', () => {
    controller.expectOne(list()).flush(
      pageOf([
        conversation({
          listingAvailable: false,
          listing: summary({ title: 'Sold bike', status: 'SOLD' }),
        }),
      ]),
    );
    fixture.detectChanges();

    expect(text(rows()[0])).toContain('Sold bike');
    expect(text(rows()[0].querySelector('.badge-danger'))).toBe('Sold');
  });

  it('says plainly that an ad was taken down, without inventing a title', () => {
    controller
      .expectOne(list())
      .flush(pageOf([conversation({ listingAvailable: false, listing: null })]));
    fixture.detectChanges();

    expect(text(rows()[0])).toContain('This ad is no longer available');
    expect(text(rows()[0].querySelector('.badge-danger'))).toBe('Taken down');
  });

  it('shows a neutral name for a person whose account is gone', () => {
    controller
      .expectOne(list())
      .flush(
        pageOf([conversation({ otherMember: { id: 'u-3', displayName: null, active: false } })]),
      );
    fixture.detectChanges();

    expect(text(rows()[0].querySelector('h2'))).toBe('Former member');
  });

  it('shows a message as the plain text it is, never as markup', () => {
    controller.expectOne(list()).flush(
      pageOf([
        conversation({
          lastMessage: {
            text: '<b>hello</b> <img src=x onerror=alert(1)>',
            mine: false,
            sentAt: '2026-11-21T09:30:00Z',
          },
        }),
      ]),
    );
    fixture.detectChanges();

    expect(text(rows()[0])).toContain('<b>hello</b> <img src=x onerror=alert(1)>');
    expect(rows()[0].querySelector('b')).toBeNull();
    expect(root.querySelectorAll('li img')).toHaveLength(1); // only the photo of the ad
  });

  it('copes with a conversation that has no message yet', () => {
    controller.expectOne(list()).flush(pageOf([conversation({ lastMessage: null })]));
    fixture.detectChanges();

    expect(text(rows()[0])).toContain('No messages yet');
  });

  it('shows the error and tries again when asked', () => {
    controller.expectOne(list()).flush(
      {
        title: 'Server error',
        status: 500,
        detail: 'Something went wrong. Please try again.',
        code: 'INTERNAL_ERROR',
      },
      { status: 500, statusText: 'Server Error' },
    );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong');
    root.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(list()).flush(pageOf([conversation()]));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('moves between pages', () => {
    controller
      .expectOne(list())
      .flush(pageOf([conversation({ id: 'c-1' })], { totalPages: 2, totalElements: 21 }));
    fixture.detectChanges();

    root.querySelector<HTMLButtonElement>('app-pager button:last-of-type')?.click();
    fixture.detectChanges();
    controller
      .expectOne(list(1))
      .flush(pageOf([conversation({ id: 'c-21' })], { page: 1, totalPages: 2, totalElements: 21 }));
    fixture.detectChanges();

    expect(rows()[0].querySelector('a')?.getAttribute('href')).toBe('/messages/c-21');
  });
});

describe('Inbox keeping itself up to date', () => {
  let fixture: ComponentFixture<Inbox>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const list = (page = 0) => `/api/v1/conversations?page=${page}&size=20`;
  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const beat = () => vi.advanceTimersByTime(INBOX_REFRESH_MS);

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [Inbox],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Inbox);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    controller.verify();
  });

  function showFirstPage(content = [conversation({ id: 'c-1' })], totalPages = 1): void {
    controller.expectOne(list()).flush(pageOf(content, { totalPages }));
    fixture.detectChanges();
  }

  it('looks for news every half minute and shows it without a loading flash', () => {
    showFirstPage();
    expect(root.querySelector('.badge-brand')).toBeNull();

    beat();
    fixture.detectChanges();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull(); // quiet: the list stays on screen
    controller.expectOne(list()).flush(pageOf([conversation({ id: 'c-1', unreadCount: 2 })]));
    fixture.detectChanges();

    expect(text(root.querySelector('.badge-brand'))).toBe('2');
    expect(root.querySelectorAll('ul > li')).toHaveLength(1);
  });

  it('shows a conversation that appears', () => {
    showFirstPage();

    beat();
    controller
      .expectOne(list())
      .flush(pageOf([conversation({ id: 'c-2' }), conversation({ id: 'c-1' })]));
    fixture.detectChanges();

    expect(root.querySelectorAll('ul > li')).toHaveLength(2);
  });

  it('leaves the list as it is when a check fails', () => {
    showFirstPage();

    beat();
    controller
      .expectOne(list())
      .flush({ title: 'x', status: 500, detail: 'x' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(root.querySelectorAll('ul > li')).toHaveLength(1);
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('does not look while the tab is in the background', () => {
    showFirstPage();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    beat();

    controller.expectNone(list());
  });

  it('does not look while the first answer is still on its way', () => {
    const pending = controller.expectOne(list());

    beat();
    controller.expectNone(list());
    pending.flush(pageOf([]));
  });

  it('asks one question at a time', () => {
    showFirstPage();

    beat();
    const pending = controller.expectOne(list());
    beat();
    controller.expectNone(list());
    pending.flush(pageOf([conversation({ id: 'c-1' })]));
  });

  it('drops a slow answer for a page the person has already left', () => {
    showFirstPage([conversation({ id: 'c-1' })], 2);

    beat();
    const stale = controller.expectOne(list());
    root.querySelector<HTMLButtonElement>('app-pager button:last-of-type')?.click();
    fixture.detectChanges();
    const next = controller.expectOne(list(1));

    stale.flush(pageOf([conversation({ id: 'c-old' })], { totalPages: 2 }));
    next.flush(pageOf([conversation({ id: 'c-21' })], { page: 1, totalPages: 2 }));
    fixture.detectChanges();

    expect(
      Array.from(root.querySelectorAll('ul > li a')).map((a) => a.getAttribute('href')),
    ).toEqual(['/messages/c-21']);
  });

  it('stops when the page is left', () => {
    showFirstPage();

    fixture.destroy();
    beat();

    controller.expectNone(list());
  });
});
