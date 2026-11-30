import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { NotificationStore } from '../../core/notifications/notification-store';
import { Toasts } from '../../core/notifications/toasts';
import { notification } from '../../testing/notification-fixtures';
import { pageOf } from '../../testing/listing-fixtures';
import { NOTIFICATIONS_REFRESH_MS, Notifications } from './notifications';

describe('Notifications', () => {
  let fixture: ComponentFixture<Notifications>;
  let controller: HttpTestingController;
  let root: HTMLElement;
  let store: {
    unread: ReturnType<typeof signal<number>>;
    change: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
  };

  const list = (page = 0, unread = false) =>
    `/api/v1/notifications?page=${page}&size=20${unread ? '&unread=true' : ''}`;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = () => Array.from(root.querySelectorAll('ul > li'));
  const button = (label: string, within: ParentNode = root) =>
    Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label),
    );

  beforeEach(async () => {
    store = { unread: signal(2), change: vi.fn(), set: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationStore, useValue: store },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Notifications);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    controller.verify();
  });

  function load(items = [notification()], page = 0): void {
    controller.expectOne(list(page)).flush({ ...pageOf(items), page, totalPages: 1 });
    fixture.detectChanges();
  }

  it('shows placeholders while the list loads', () => {
    expect(text(root.querySelector('h1'))).toBe('Notifications');
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(list()).flush(pageOf([]));
  });

  it('says there is nothing yet when the list is empty', () => {
    load([]);

    expect(root.textContent).toContain('No notifications yet');
    expect(rows()).toHaveLength(0);
  });

  it('shows each notification with its words and its time', () => {
    load([
      notification({ id: 'n-1', title: 'Your ad was approved', body: '"iPhone 13" is now live.' }),
    ]);

    const [row] = rows();
    expect(text(row.querySelector('h2'))).toContain('Your ad was approved');
    expect(text(row)).toContain('"iPhone 13" is now live.');
    expect(row.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-21T09:30:00Z');
    expect(row.querySelector('time')?.textContent?.trim()).not.toBe('');
  });

  it('links a notification about an ad to the ad and one about a chat to the chat; a report has no link', () => {
    load([
      notification({ id: 'n-1', referenceType: 'LISTING', referenceId: 'l-9' }),
      notification({
        id: 'n-2',
        type: 'NEW_MESSAGE',
        title: 'New message from Sita',
        referenceType: 'CONVERSATION',
        referenceId: 'c-4',
      }),
      notification({
        id: 'n-3',
        type: 'REPORT_RESOLVED',
        title: 'Thank you for your report',
        referenceType: 'REPORT',
        referenceId: 'r-1',
      }),
    ]);

    const [ad, chat, report] = rows();
    expect(ad.querySelector('h2 a')?.getAttribute('href')).toBe('/listings/l-9');
    expect(chat.querySelector('h2 a')?.getAttribute('href')).toBe('/messages/c-4');
    expect(report.querySelector('h2 a')).toBeNull();
    expect(text(report.querySelector('h2'))).toContain('Thank you for your report');
  });

  it('marks what is unread with the word "New", not only with weight or colour', () => {
    load([
      notification({ id: 'n-1', read: false }),
      notification({ id: 'n-2', read: true, readAt: '2026-11-21T10:00:00Z' }),
    ]);

    const [unread, read] = rows();
    expect(text(unread.querySelector('.badge-brand'))).toBe('New');
    expect(unread.querySelector('h2')?.className).toContain('font-semibold');
    expect(read.querySelector('.badge-brand')).toBeNull();
    expect(button('Mark as read', unread)).toBeDefined();
    expect(button('Mark as read', read)).toBeUndefined();
  });

  it('gives every button a name that says which notification it is about', () => {
    load([notification({ title: 'Your ad was rejected' })]);

    expect(button('Mark as read: Your ad was rejected')).toBeDefined();
    expect(button('Delete: Your ad was rejected')).toBeDefined();
  });

  describe('reading', () => {
    it('marks one as read and lowers the number on the bell', () => {
      load([notification({ id: 'n-1' }), notification({ id: 'n-2' })]);

      button('Mark as read', rows()[0])?.click();
      const request = controller.expectOne('/api/v1/notifications/n-1/read');
      expect(request.request.method).toBe('PATCH');
      request.flush(notification({ id: 'n-1', read: true, readAt: '2026-11-21T10:00:00Z' }));
      fixture.detectChanges();

      expect(rows()[0].querySelector('.badge-brand')).toBeNull();
      expect(rows()[1].querySelector('.badge-brand')).not.toBeNull();
      expect(store.change).toHaveBeenCalledWith(-1);
    });

    it('counts following a link as reading it, and not twice when it was read already', () => {
      load([
        notification({ id: 'n-1' }),
        notification({ id: 'n-2', read: true, readAt: '2026-11-21T10:00:00Z' }),
      ]);

      rows()[1]
        .querySelector<HTMLAnchorElement>('h2 a')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      controller.expectNone('/api/v1/notifications/n-2/read');

      rows()[0]
        .querySelector<HTMLAnchorElement>('h2 a')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      controller
        .expectOne('/api/v1/notifications/n-1/read')
        .flush(notification({ id: 'n-1', read: true }));
      expect(store.change).toHaveBeenCalledTimes(1);
    });

    it('tells the person when marking fails, and keeps the notification unread', () => {
      load();

      button('Mark as read')?.click();
      controller
        .expectOne('/api/v1/notifications/n-1/read')
        .flush(
          { title: 'x', status: 500, detail: 'Something broke.' },
          { status: 500, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(
        TestBed.inject(Toasts)
          .list()
          .map((toast) => toast.message),
      ).toContain('Something broke.');
      expect(rows()[0].querySelector('.badge-brand')).not.toBeNull();
      expect(store.change).not.toHaveBeenCalled();
    });

    it('marks everything as read, takes the number from the answer and shows the list as the server has it', () => {
      load([notification({ id: 'n-1' }), notification({ id: 'n-2' })]);

      button('Mark all as read')?.click();
      fixture.detectChanges();
      expect(button('Marking…')?.disabled).toBe(true);
      controller.expectOne('/api/v1/notifications/read-all').flush({ unread: 0 });
      expect(store.set).toHaveBeenCalledWith(0);
      fixture.detectChanges(); // the list is asked for again once the page has seen the change
      controller
        .expectOne(list())
        .flush(
          pageOf([
            notification({ id: 'n-1', read: true }),
            notification({ id: 'n-2', read: true }),
          ]),
        );
      fixture.detectChanges();

      expect(root.querySelectorAll('.badge-brand')).toHaveLength(0);
    });

    it('has nothing to mark when nothing is unread', () => {
      store.unread.set(0);
      load();
      fixture.detectChanges();

      expect(button('Mark all as read')?.disabled).toBe(true);
    });
  });

  describe('deleting', () => {
    it('removes the notification from the list and lowers the number if it was unread', () => {
      load([
        notification({ id: 'n-1', title: 'First' }),
        notification({ id: 'n-2', title: 'Second' }),
      ]);

      button('Delete: First')?.click();
      const request = controller.expectOne('/api/v1/notifications/n-1');
      expect(request.request.method).toBe('DELETE');
      request.flush(null);
      fixture.detectChanges();

      expect(rows()).toHaveLength(1);
      expect(text(rows()[0].querySelector('h2'))).toContain('Second');
      expect(store.change).toHaveBeenCalledWith(-1);
    });

    it('does not touch the number when a read notification is deleted', () => {
      load([notification({ id: 'n-1', read: true, readAt: '2026-11-21T10:00:00Z' })]);

      button('Delete')?.click();
      controller.expectOne('/api/v1/notifications/n-1').flush(null);

      expect(store.change).not.toHaveBeenCalled();
    });

    it('sends the deletion once, however often the button is pressed', () => {
      load();

      button('Delete')?.click();
      button('Delete')?.click();

      controller.expectOne('/api/v1/notifications/n-1').flush(null);
    });

    it('keeps the notification and says why when the deletion fails', () => {
      load();

      button('Delete')?.click();
      controller
        .expectOne('/api/v1/notifications/n-1')
        .flush(
          { title: 'x', status: 404, detail: 'Notification with id x was not found.' },
          { status: 404, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(rows()).toHaveLength(1);
      expect(button('Delete')?.disabled).toBe(false);
      expect(TestBed.inject(Toasts).list()).toHaveLength(1);
    });

    it('goes back a page when the last notification of a later page is deleted', () => {
      const pager = (page: number) => ({
        ...pageOf([notification({ id: 'n-last' })]),
        page,
        totalPages: 2,
        totalElements: 21,
      });
      load();
      fixture.componentInstance['pageIndex'].set(1);
      fixture.detectChanges();
      controller.expectOne(list(1)).flush(pager(1));
      fixture.detectChanges();

      button('Delete')?.click();
      controller.expectOne('/api/v1/notifications/n-last').flush(null);
      fixture.detectChanges();

      controller.expectOne(list(0)).flush(pageOf([notification({ id: 'n-1' })]));
    });
  });

  describe('the filter', () => {
    it('asks only for the unread ones, from the first page, and shows its own empty message', () => {
      load();

      button('Unread only')?.click();
      fixture.detectChanges();
      controller.expectOne(list(0, true)).flush(pageOf([]));
      fixture.detectChanges();

      expect(button('Unread only')?.getAttribute('aria-pressed')).toBe('true');
      expect(button('All')?.getAttribute('aria-pressed')).toBe('false');
      expect(root.textContent).toContain('Nothing unread');
    });

    it('lets a notification that was just read leave the unread view', () => {
      load();
      button('Unread only')?.click();
      fixture.detectChanges();
      controller
        .expectOne(list(0, true))
        .flush(pageOf([notification({ id: 'n-1' }), notification({ id: 'n-2' })]));
      fixture.detectChanges();

      button('Mark as read', rows()[0])?.click();
      controller
        .expectOne('/api/v1/notifications/n-1/read')
        .flush(notification({ id: 'n-1', read: true }));
      fixture.detectChanges();

      expect(rows()).toHaveLength(1);
    });
  });

  describe('trouble', () => {
    it('shows the reason and a way to try again when the list cannot be loaded', () => {
      controller
        .expectOne(list())
        .flush(
          { title: 'x', status: 503, detail: 'The service is busy.' },
          { status: 503, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(root.querySelector('[role="alert"]')?.textContent).toContain('The service is busy.');
      button('Try again')?.click();
      fixture.detectChanges();
      controller.expectOne(list()).flush(pageOf([notification()]));
      fixture.detectChanges();

      expect(rows()).toHaveLength(1);
    });
  });

  describe('keeping up', () => {
    /** The timers must be fake before the page starts its own, so the page is created again after they are. */
    beforeEach(() => {
      controller.expectOne(list()).flush(pageOf([]));
      fixture.destroy();
      vi.useFakeTimers();
      fixture = TestBed.createComponent(Notifications);
      root = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
    });

    it('looks for news every half minute without showing the placeholders again', () => {
      load([notification({ id: 'n-1' })]);

      vi.advanceTimersByTime(NOTIFICATIONS_REFRESH_MS);
      expect(root.querySelector('[aria-busy="true"]')).toBeNull();
      controller
        .expectOne(list())
        .flush(pageOf([notification({ id: 'n-2', title: 'Newer' }), notification({ id: 'n-1' })]));
      fixture.detectChanges();

      expect(rows()).toHaveLength(2);
      expect(text(rows()[0].querySelector('h2'))).toContain('Newer');
    });

    it('leaves the list as it is when the check fails', () => {
      load([notification({ id: 'n-1' })]);

      vi.advanceTimersByTime(NOTIFICATIONS_REFRESH_MS);
      controller
        .expectOne(list())
        .flush({ title: 'x', status: 500 }, { status: 500, statusText: 'x' });
      fixture.detectChanges();

      expect(rows()).toHaveLength(1);
    });
  });
});
