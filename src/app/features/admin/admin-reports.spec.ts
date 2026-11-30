import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { adminListing, adminReport } from '../../testing/admin-fixtures';
import { pageOf, summary } from '../../testing/listing-fixtures';
import { AdminReports } from './admin-reports';

describe('AdminReports', () => {
  let fixture: ComponentFixture<AdminReports>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const url = (query = 'status=OPEN', page = 0) =>
    `/api/v1/admin/reports?${query}${query ? '&' : ''}page=${page}&size=20`;
  const decisionUrl = (id = 'r-1') => `/api/v1/admin/reports/${id}`;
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
  const note = () => root.querySelector<HTMLTextAreaElement>('#report-note')!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminReports],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { user: signal({ id: 'me' }) } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminReports);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(reports = [adminReport()]): void {
    controller.expectOne(url()).flush(pageOf(reports));
    fixture.detectChanges();
  }

  function typeNote(value: string): void {
    note().value = value;
    note().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const submit = () => {
    root
      .querySelector<HTMLFormElement>('li form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };

  it('starts with what is new, and shows placeholders while it loads', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(root.querySelector<HTMLSelectElement>('#reports-status')?.value).toBe('OPEN');
    controller.expectOne(url()).flush(pageOf([]));
  });

  it('says when nothing is new, and says something else for other filters', () => {
    load([]);
    expect(root.textContent).toContain('No new reports');

    const status = root.querySelector<HTMLSelectElement>('#reports-status')!;
    status.value = 'DISMISSED';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('status=DISMISSED')).flush(pageOf([]));
    fixture.detectChanges();

    expect(root.textContent).toContain('No reports found');
  });

  it('shows why it was filed, by whom, and the listing it is about with its seller', () => {
    load([adminReport({ listing: adminListing({ unhandledReports: 3 }) })]);

    const [row] = rows();
    expect(text(row.querySelector('h3'))).toContain('Scam or fraud');
    expect(text(row.querySelector('h3 .badge-danger'))).toBe('New');
    expect(text(row)).toContain('Ram Thapa (ram@example.com)');
    expect(text(row.querySelector('blockquote'))).toBe('Wants an advance payment');
    expect(row.querySelector('a[href="/listings/l-1"]')?.textContent).toContain(
      'iPhone 13, 128 GB',
    );
    expect(text(row)).toContain('Sold by Sita Sharma');
    expect(text(row)).toContain('3 reports waiting on this ad');
    expect(row.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-29T09:00:00Z');
  });

  it('copes with a missing description, reporter and listing', () => {
    load([adminReport({ description: null, reporter: null, listing: null })]);

    expect(rows()[0].querySelector('blockquote')).toBeNull();
    expect(text(rows()[0])).toContain('an unknown account');
  });

  it('shows who decided a handled report, when, and what they noted, and offers no more buttons', () => {
    load([
      adminReport({
        status: 'RESOLVED',
        reviewedAt: '2026-11-30T10:00:00Z',
        resolutionNote: 'Photos copied',
        reviewer: {
          id: 'a-1',
          displayName: 'The Boss',
          email: 'boss@example.com',
          status: 'ACTIVE',
        },
      }),
    ]);

    expect(text(rows()[0])).toContain('Decided by The Boss');
    expect(text(rows()[0])).toContain('Photos copied');
    expect(text(rows()[0].querySelector('.badge-success'))).toBe('Resolved');
    expect(rows()[0].querySelectorAll('button')).toHaveLength(0);
  });

  describe('taking a report up', () => {
    it('offers it only for a new report, and marks it under review', () => {
      load();
      expect(button('Take up')).toBeDefined();

      button('Take up this report')?.click();
      const request = controller.expectOne(decisionUrl());
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({
        status: 'UNDER_REVIEW',
        note: null,
        removeListing: false,
      });
      request.flush(adminReport({ status: 'UNDER_REVIEW' }));
      fixture.detectChanges();
      controller.expectOne(url()).flush(pageOf([adminReport({ status: 'UNDER_REVIEW' })]));
      fixture.detectChanges();

      expect(toasts()).toContain('You took the report up.');
      expect(button('Take up')).toBeUndefined();
      expect(button('Resolve')).toBeDefined();
    });

    it('is not offered again for a report that is already under review', () => {
      load([adminReport({ status: 'UNDER_REVIEW' })]);

      expect(button('Take up')).toBeUndefined();
      expect(button('Resolve')).toBeDefined();
      expect(button('Dismiss')).toBeDefined();
    });
  });

  describe('dismissing', () => {
    it('asks for an optional note and says the reporter will not see it', () => {
      load();

      button('Dismiss this report')?.click();
      fixture.detectChanges();

      expect(text(root.querySelector('li form h4'))).toBe('Dismiss this report');
      expect(text(root.querySelector('li form'))).toContain('They do not see your note.');
      expect(text(root.querySelector('label[for="report-note"]'))).toBe('Note (optional)');
      expect(root.querySelector('#take-down')).toBeNull();
    });

    it('sends the decision and shows the queue as it is now', () => {
      load();
      button('Dismiss this report')?.click();
      fixture.detectChanges();
      typeNote('  Registered shop  ');

      submit();
      const request = controller.expectOne(decisionUrl());
      expect(request.request.body).toEqual({
        status: 'DISMISSED',
        note: 'Registered shop',
        removeListing: false,
      });
      request.flush(adminReport({ status: 'DISMISSED' }));
      fixture.detectChanges();
      controller.expectOne(url()).flush(pageOf([]));
      fixture.detectChanges();

      expect(toasts()).toContain('The report was dismissed.');
      expect(rows()).toHaveLength(0);
    });

    it('works without a note', () => {
      load();
      button('Dismiss this report')?.click();
      fixture.detectChanges();

      submit();

      const request = controller.expectOne(decisionUrl());
      expect(request.request.body).toEqual({
        status: 'DISMISSED',
        note: null,
        removeListing: false,
      });
      request.flush(adminReport({ status: 'DISMISSED' }));
      controller.expectOne(url()).flush(pageOf([]));
    });
  });

  describe('resolving', () => {
    it('offers to take the ad down only for an ad that can be taken down', () => {
      load([
        adminReport({ id: 'r-1' }),
        adminReport({
          id: 'r-2',
          listing: adminListing({ listing: summary({ id: 'l-9', status: 'ARCHIVED' }) }),
        }),
      ]);

      button('Resolve this report', rows()[0])?.click();
      fixture.detectChanges();
      expect(root.querySelector('#take-down')).not.toBeNull();

      button('Resolve this report', rows()[1])?.click();
      fixture.detectChanges();
      expect(root.querySelector('#take-down')).toBeNull();
    });

    it("does not offer to take down the signed-in administrator's own ad", () => {
      load([
        adminReport({
          listing: adminListing({
            seller: {
              id: 'me',
              displayName: 'The Boss',
              email: 'boss@example.com',
              status: 'ACTIVE',
            },
          }),
        }),
      ]);

      button('Resolve this report')?.click();
      fixture.detectChanges();

      expect(root.querySelector('#take-down')).toBeNull();
    });

    it('resolves without taking the ad down', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();
      typeNote('Seller fixed the description');

      submit();

      const request = controller.expectOne(decisionUrl());
      expect(request.request.body).toEqual({
        status: 'RESOLVED',
        note: 'Seller fixed the description',
        removeListing: false,
      });
      request.flush(adminReport({ status: 'RESOLVED' }));
      controller.expectOne(url()).flush(pageOf([]));
    });

    it('needs the seller-facing note when the ad is taken down, and says so', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();
      root.querySelector<HTMLInputElement>('#take-down')!.click();
      fixture.detectChanges();

      expect(text(root.querySelector('label[for="report-note"]'))).toBe(
        'Why is the ad taken down? The seller reads this.',
      );
      expect(note().getAttribute('maxlength')).toBe('500');
      submit();

      controller.expectNone(decisionUrl());
      expect(root.querySelector('#report-note-error')?.textContent).toContain(
        'Say why the ad is taken down',
      );
      expect(note().getAttribute('aria-invalid')).toBe('true');
    });

    it('takes the ad down with the note the seller will read', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();
      root.querySelector<HTMLInputElement>('#take-down')!.click();
      fixture.detectChanges();
      typeNote('Photos copied from another website');

      submit();

      const request = controller.expectOne(decisionUrl());
      expect(request.request.body).toEqual({
        status: 'RESOLVED',
        note: 'Photos copied from another website',
        removeListing: true,
      });
      request.flush(adminReport({ status: 'RESOLVED' }));
      controller.expectOne(url()).flush(pageOf([]));
      fixture.detectChanges();

      expect(toasts()).toContain('The report was resolved.');
    });

    it('keeps the note next to its field when the server refuses it', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();
      typeNote('x');

      submit();
      controller.expectOne(decisionUrl()).flush(
        {
          title: 'x',
          status: 400,
          detail: 'bad',
          errors: [{ field: 'note', message: 'must be at most 1000 characters' }],
        },
        { status: 400, statusText: 'x' },
      );
      fixture.detectChanges();

      expect(root.querySelector('#report-note-error')?.textContent).toContain(
        'must be at most 1000 characters',
      );
    });

    it('says so, and shows the queue as it is now, when somebody else decided first', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();

      submit();
      controller
        .expectOne(decisionUrl())
        .flush(
          { title: 'x', status: 422, detail: 'This report was already handled.' },
          { status: 422, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(toasts()).toContain('This report was already handled.');
      expect(root.querySelector('li form')).toBeNull();
      controller.expectOne(url()).flush(pageOf([]));
    });

    it('sends the decision once however often the form is submitted', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();

      submit();
      submit();

      controller.expectOne(decisionUrl()).flush(adminReport({ status: 'RESOLVED' }));
      controller.expectOne(url()).flush(pageOf([]));
    });

    it('closes the panel on Cancel and sends nothing', () => {
      load();
      button('Resolve this report')?.click();
      fixture.detectChanges();

      button('Cancel')?.click();
      fixture.detectChanges();

      expect(root.querySelector('li form')).toBeNull();
    });
  });

  it('narrows by reason and status, and gives every control a label', () => {
    load();
    const reason = root.querySelector<HTMLSelectElement>('#reports-reason')!;
    reason.value = 'SPAM';
    reason.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('status=OPEN&reason=SPAM')).flush(pageOf([]));

    expect(root.querySelector('label[for="reports-status"]')?.textContent?.trim()).toBe('Status');
    expect(root.querySelector('label[for="reports-reason"]')?.textContent?.trim()).toBe('Reason');
  });

  it('shows the reason and a way to try again when the queue cannot be loaded', () => {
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
    controller.expectOne(url()).flush(pageOf([adminReport()]));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
  });
});
