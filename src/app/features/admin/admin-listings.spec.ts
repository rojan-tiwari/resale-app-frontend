import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { adminListing } from '../../testing/admin-fixtures';
import { pageOf, summary } from '../../testing/listing-fixtures';
import { AdminListings } from './admin-listings';

describe('AdminListings', () => {
  let fixture: ComponentFixture<AdminListings>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const url = (query = '', page = 0) =>
    `/api/v1/admin/listings?${query}${query ? '&' : ''}page=${page}&size=20`;
  const statusUrl = (id = 'l-1') => `/api/v1/listings/${id}/status`;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = () => Array.from(root.querySelectorAll('ul > li'));
  const button = (label: string, within: ParentNode = root) =>
    Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label),
    );
  const toasts = () =>
    TestBed.inject(Toasts)
      .list()
      .map((toast) => toast.message);
  const waiting = () =>
    adminListing({
      listing: summary({ id: 'l-1', title: 'Waiting phone', status: 'PENDING_REVIEW' }),
    });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminListings],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { user: signal({ id: 'me' }) } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminListings);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(items = [adminListing()]): void {
    controller.expectOne(url()).flush(pageOf(items));
    fixture.detectChanges();
  }

  it('shows placeholders while the listings load', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(url()).flush(pageOf([]));
  });

  it('says so when nothing is found, and says nothing waits when the review queue is empty', () => {
    load([]);
    expect(root.textContent).toContain('No listings found');

    const status = root.querySelector<HTMLSelectElement>('#listings-status')!;
    status.value = 'PENDING_REVIEW';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('status=PENDING_REVIEW')).flush(pageOf([]));
    fixture.detectChanges();

    expect(root.textContent).toContain('Nothing is waiting for review.');
  });

  it('shows each listing with its status, price, seller and reports', () => {
    load([adminListing({ unhandledReports: 2 })]);

    const [row] = rows();
    expect(row.querySelector('h3 a')?.getAttribute('href')).toBe('/listings/l-1');
    expect(text(row.querySelector('h3 a'))).toBe('iPhone 13, 128 GB');
    expect(text(row.querySelector('.badge-success'))).toBe('Live');
    expect(text(row.querySelector('.badge-danger'))).toBe('2 reports waiting');
    expect(text(row)).toContain('Rs.');
    expect(text(row)).toContain('Sold by Sita Sharma (sita.sharma@example.com)');
    expect(row.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('says "1 report" in the singular, and names a seller whose account is suspended', () => {
    load([
      adminListing({
        unhandledReports: 1,
        seller: { id: 'u-2', displayName: 'Ram', email: 'ram@example.com', status: 'SUSPENDED' },
      }),
    ]);

    expect(text(rows()[0].querySelector('.badge-danger'))).toBe('1 report waiting');
    expect(text(rows()[0])).toContain('Suspended');
  });

  it('shows why a rejected listing was rejected', () => {
    load([
      adminListing({
        listing: summary({ id: 'l-1', status: 'REJECTED' }),
        rejectionReason: 'Photos are copied',
      }),
    ]);

    expect(text(rows()[0])).toContain('Rejected: Photos are copied');
  });

  it('copes with a seller that is unknown', () => {
    load([adminListing({ seller: null })]);

    expect(text(rows()[0])).toContain('Seller unknown');
  });

  describe('which buttons a listing has', () => {
    const names = () => Array.from(rows()[0].querySelectorAll('button')).map((b) => text(b));

    it('has approve, reject and take down while it waits for review', () => {
      load([waiting()]);

      expect(names()).toEqual(['Approve', 'Reject', 'Take down']);
    });

    it('has reject and take down while it is live or reserved', () => {
      load([adminListing({ listing: summary({ status: 'RESERVED' }) })]);

      expect(names()).toEqual(['Reject', 'Take down']);
    });

    it('has none for a listing in any other status', () => {
      load([
        adminListing({ listing: summary({ id: 'l-a', status: 'DRAFT' }) }),
        adminListing({ listing: summary({ id: 'l-b', status: 'SOLD' }) }),
        adminListing({ listing: summary({ id: 'l-c', status: 'REJECTED' }) }),
        adminListing({ listing: summary({ id: 'l-d', status: 'ARCHIVED' }) }),
      ]);

      expect(root.querySelectorAll('li button')).toHaveLength(0);
    });

    it("has none for the administrator's own listing: it is theirs to manage as a seller", () => {
      load([
        adminListing({
          seller: {
            id: 'me',
            displayName: 'The Boss',
            email: 'boss@example.com',
            status: 'ACTIVE',
          },
        }),
      ]);

      expect(root.querySelectorAll('li button')).toHaveLength(0);
    });

    it('names the listing in every button, for a screen reader', () => {
      load([waiting()]);

      expect(button('Approve: Waiting phone')).toBeDefined();
      expect(button('Reject: Waiting phone')).toBeDefined();
      expect(button('Take down: Waiting phone')).toBeDefined();
    });
  });

  describe('approving and taking down', () => {
    it('asks first, then moves the listing live and says so', () => {
      load([waiting()]);

      button('Approve: Waiting phone')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain('Approve this ad?');
      button('Yes, approve')?.click();

      const request = controller.expectOne(statusUrl());
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ status: 'ACTIVE', reason: null });
      request.flush({ id: 'l-1', status: 'ACTIVE', rejectionReason: null });
      fixture.detectChanges();

      expect(text(rows()[0].querySelector('.badge-success'))).toBe('Live');
      expect(toasts()).toContain('The ad is live.');
      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('takes a listing down once confirmed', () => {
      load();

      button('Take down: iPhone 13, 128 GB')?.click();
      fixture.detectChanges();
      button('Yes, take down')?.click();

      const request = controller.expectOne(statusUrl());
      expect(request.request.body).toEqual({ status: 'ARCHIVED', reason: null });
      request.flush({ id: 'l-1', status: 'ARCHIVED', rejectionReason: null });
      fixture.detectChanges();

      expect(text(rows()[0].querySelector('.badge-neutral'))).toBe('Archived');
      expect(button('Take down')).toBeUndefined();
    });

    it('does nothing when cancelled', () => {
      load();
      button('Take down: iPhone 13, 128 GB')?.click();
      fixture.detectChanges();

      button('Cancel')?.click();
      fixture.detectChanges();

      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('sends the move once however often it is confirmed', () => {
      load();
      button('Take down: iPhone 13, 128 GB')?.click();
      fixture.detectChanges();

      button('Yes, take down')?.click();
      button('Yes, take down')?.click();

      controller.expectOne(statusUrl()).flush({ id: 'l-1', status: 'ARCHIVED' });
    });

    it('says what went wrong and shows the listing as it is now when the move is not allowed any more', () => {
      load();
      button('Take down: iPhone 13, 128 GB')?.click();
      fixture.detectChanges();

      button('Yes, take down')?.click();
      controller.expectOne(statusUrl()).flush(
        {
          title: 'x',
          status: 422,
          detail: 'A listing that is archived cannot be moved to archived.',
        },
        { status: 422, statusText: 'x' },
      );
      fixture.detectChanges();

      expect(toasts()).toContain('A listing that is archived cannot be moved to archived.');
      controller
        .expectOne(url())
        .flush(pageOf([adminListing({ listing: summary({ id: 'l-1', status: 'ARCHIVED' }) })]));
    });
  });

  describe('rejecting', () => {
    function openForm(): HTMLTextAreaElement {
      load();
      button('Reject: iPhone 13, 128 GB')?.click();
      fixture.detectChanges();
      return root.querySelector<HTMLTextAreaElement>('#reason-l-1')!;
    }

    function type(textarea: HTMLTextAreaElement, value: string): void {
      textarea.value = value;
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    const submit = () =>
      root
        .querySelector<HTMLFormElement>('li form')!
        .dispatchEvent(new Event('submit', { cancelable: true }));

    it('asks why, with a label and a hint that the seller reads it', () => {
      const textarea = openForm();

      expect(root.querySelector('label[for="reason-l-1"]')?.textContent).toContain(
        'Why is this ad rejected?',
      );
      expect(textarea.getAttribute('maxlength')).toBe('500');
      expect(root.querySelector('#reason-hint-l-1')?.textContent).toContain(
        'The seller reads this',
      );
    });

    it('refuses to send without a reason', () => {
      const textarea = openForm();
      type(textarea, '  ');

      submit();
      fixture.detectChanges();

      controller.expectNone(statusUrl());
      expect(root.querySelector('li form [role="alert"]')?.textContent).toContain(
        'Say why the ad is rejected',
      );
      expect(textarea.getAttribute('aria-invalid')).toBe('true');
    });

    it('sends the reason and shows the listing as rejected, with the reason', () => {
      const textarea = openForm();
      type(textarea, ' Photos are copied from a website ');

      submit();
      fixture.detectChanges();
      const request = controller.expectOne(statusUrl());
      expect(request.request.body).toEqual({
        status: 'REJECTED',
        reason: 'Photos are copied from a website',
      });
      request.flush({
        id: 'l-1',
        status: 'REJECTED',
        rejectionReason: 'Photos are copied from a website',
      });
      fixture.detectChanges();

      expect(text(rows()[0].querySelector('.badge-danger'))).toBe('Rejected');
      expect(text(rows()[0])).toContain('Rejected: Photos are copied from a website');
      expect(toasts()).toContain('The ad was rejected.');
      expect(root.querySelector('li form')).toBeNull();
    });

    it('keeps a reason the server refuses next to its field', () => {
      const textarea = openForm();
      type(textarea, 'x');

      submit();
      controller.expectOne(statusUrl()).flush(
        {
          title: 'x',
          status: 400,
          detail: 'bad',
          errors: [{ field: 'reason', message: 'must be at most 500 characters' }],
        },
        { status: 400, statusText: 'x' },
      );
      fixture.detectChanges();

      expect(root.querySelector('li form [role="alert"]')?.textContent).toContain(
        'must be at most 500 characters',
      );
    });
  });

  describe('searching and filtering', () => {
    it("shows only one member's ads when the page is opened from their account, and offers the whole list again", () => {
      fixture.componentRef.setInput('seller', 'u-7');
      fixture.detectChanges();
      controller.expectOne(url()); // the first question is dropped for the new one: nothing to answer
      controller.expectOne(url('sellerId=u-7')).flush(pageOf([adminListing()]));
      fixture.detectChanges();

      expect(text(root.querySelector('form'))).toContain('Only the ads of one member.');
      expect(root.querySelector('form a')?.getAttribute('href')).toBe('/admin/listings');
    });

    it('searches by title when the form is submitted, from the first page', () => {
      load();
      const input = root.querySelector<HTMLInputElement>('#listings-query')!;
      input.value = ' camera ';
      input.dispatchEvent(new Event('input'));

      root
        .querySelector<HTMLFormElement>('form[role="search"]')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();

      controller.expectOne(url('query=camera')).flush(pageOf([]));
    });

    it('narrows by status and gives every control a label', () => {
      load();
      const status = root.querySelector<HTMLSelectElement>('#listings-status')!;
      status.value = 'REJECTED';
      status.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      controller.expectOne(url('status=REJECTED')).flush(pageOf([]));
      expect(root.querySelector('label[for="listings-query"]')?.textContent?.trim()).toBe(
        'Title or listing id',
      );
      expect(root.querySelector('label[for="listings-status"]')?.textContent?.trim()).toBe(
        'Status',
      );
    });

    it('pages through many listings', () => {
      controller
        .expectOne(url())
        .flush({ ...pageOf([adminListing()]), totalPages: 2, totalElements: 21 });
      fixture.detectChanges();

      button('Next')?.click();
      fixture.detectChanges();

      controller
        .expectOne(url('', 1))
        .flush({ ...pageOf([adminListing()]), page: 1, totalPages: 2, totalElements: 21 });
    });
  });

  it('shows the reason and a way to try again when the listings cannot be loaded', () => {
    controller
      .expectOne(url())
      .flush(
        { title: 'x', status: 503, detail: 'The service is busy.' },
        { status: 503, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('The service is busy.');
    button('Try again')?.click();
    fixture.detectChanges();
    controller.expectOne(url()).flush(pageOf([adminListing()]));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
  });
});
