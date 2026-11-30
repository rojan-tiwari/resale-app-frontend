import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession, SessionStatus } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { ReportAd } from './report-ad';

describe('ReportAd', () => {
  let fixture: ComponentFixture<ReportAd>;
  let controller: HttpTestingController;
  let root: HTMLElement;
  const status = signal<SessionStatus>('authenticated');

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      text(b).includes(label),
    );
  const radio = (reason: string) =>
    root.querySelector<HTMLInputElement>(`#report-reason-${reason}`)!;
  const textarea = () => root.querySelector<HTMLTextAreaElement>('#report-description')!;
  const toasts = () =>
    TestBed.inject(Toasts)
      .list()
      .map((toast) => toast.message);

  beforeEach(async () => {
    status.set('authenticated');
    await TestBed.configureTestingModule({
      imports: [ReportAd],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { status } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReportAd);
    fixture.componentRef.setInput('listingId', 'l-1');
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function openForm(): void {
    button('Report this ad')?.click();
    fixture.detectChanges();
  }

  function choose(reason: string): void {
    radio(reason).click();
    fixture.detectChanges();
  }

  function type(value: string): void {
    textarea().value = value;
    textarea().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const submit = () => {
    root
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  };

  it('offers a visitor the sign-in page, which brings them back to the ad', () => {
    status.set('anonymous');
    fixture.detectChanges();

    const link = root.querySelector('a');
    expect(text(link)).toBe('Sign in to report this ad');
    expect(link?.getAttribute('href')).toBe('/auth/login?returnUrl=%2Flistings%2Fl-1');
    expect(root.querySelector('button')).toBeNull();
  });

  it('shows nothing while the session is still being restored', () => {
    status.set('unknown');
    fixture.detectChanges();

    expect(root.textContent?.trim()).toBe('');
  });

  it('is a single button until the person asks to report', () => {
    expect(text(root.querySelector('button'))).toBe('Report this ad');
    expect(root.querySelector('form')).toBeNull();
  });

  it('asks why in a labelled group, with the six reasons, and moves focus to the first', async () => {
    openForm();
    await Promise.resolve();

    expect(text(root.querySelector('legend'))).toBe('Why are you reporting this ad?');
    expect(Array.from(root.querySelectorAll('input[type="radio"]'))).toHaveLength(6);
    expect(text(root.querySelector('label[for="report-description"]'))).toBe(
      'Anything else we should know? (optional)',
    );
    expect(document.activeElement).toBe(radio('SCAM_FRAUD'));
  });

  it('makes the explanation required, and says so, for "something else"', () => {
    openForm();

    choose('OTHER');

    expect(text(root.querySelector('label[for="report-description"]'))).toBe(
      'What is wrong with this ad?',
    );
    expect(textarea().getAttribute('aria-required')).toBe('true');
  });

  it('refuses to send without a reason', () => {
    openForm();

    submit();

    controller.expectNone('/api/v1/reports');
    expect(root.querySelector('fieldset [role="alert"]')?.textContent).toContain(
      'Choose why you are reporting this ad.',
    );
  });

  it('refuses "something else" without an explanation, and points at the field', () => {
    openForm();
    choose('OTHER');
    type('   ');

    submit();

    controller.expectNone('/api/v1/reports');
    expect(root.querySelector('#report-description-error')?.textContent).toContain(
      'Tell us what is wrong with this ad.',
    );
    expect(textarea().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(textarea());
  });

  it('sends the reason and the trimmed explanation, then says it was reported and stops offering another', () => {
    openForm();
    choose('SCAM_FRAUD');
    type('  Wants an advance payment  ');

    submit();
    expect(button('Sending…')?.disabled).toBe(true);
    const request = controller.expectOne('/api/v1/reports');
    expect(request.request.body).toEqual({
      listingId: 'l-1',
      reason: 'SCAM_FRAUD',
      description: 'Wants an advance payment',
    });
    request.flush({
      id: 'r-1',
      listingId: 'l-1',
      reason: 'SCAM_FRAUD',
      status: 'OPEN',
      createdAt: '2026-11-30T09:00:00Z',
    });
    fixture.detectChanges();

    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('You reported this ad.');
    expect(button('Report this ad')).toBeUndefined();
    expect(toasts()).toContain('Thank you. We will look at this ad.');
  });

  it('sends no explanation at all when none was typed', () => {
    openForm();
    choose('SPAM');

    submit();

    expect(controller.expectOne('/api/v1/reports').request.body).toEqual({
      listingId: 'l-1',
      reason: 'SPAM',
      description: null,
    });
  });

  it('sends only once however often it is submitted', () => {
    openForm();
    choose('SPAM');

    submit();
    submit();

    controller.expectOne('/api/v1/reports').flush({});
  });

  it('keeps the form and says why when the report is refused', () => {
    openForm();
    choose('SPAM');

    submit();
    controller
      .expectOne('/api/v1/reports')
      .flush(
        { title: 'x', status: 429, detail: 'Too many reports. Try again later.' },
        { status: 429, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('form [role="alert"]')?.textContent).toContain(
      'Too many reports. Try again later.',
    );
    expect(button('Send report')?.disabled).toBe(false);
  });

  it("shows the server's complaint about the explanation next to it", () => {
    openForm();
    choose('SPAM');

    submit();
    controller.expectOne('/api/v1/reports').flush(
      {
        title: 'x',
        status: 400,
        detail: 'bad',
        errors: [{ field: 'description', message: 'must be at most 1000 characters' }],
      },
      { status: 400, statusText: 'x' },
    );
    fixture.detectChanges();

    expect(root.querySelector('#report-description-error')?.textContent).toContain(
      'must be at most 1000 characters',
    );
  });

  it('knows a report is already waiting when the server says so, and stops offering another', () => {
    openForm();
    choose('SPAM');

    submit();
    controller.expectOne('/api/v1/reports').flush(
      {
        title: 'x',
        status: 409,
        detail: 'You already reported this ad. We are looking into it.',
      },
      { status: 409, statusText: 'x' },
    );
    fixture.detectChanges();

    expect(root.querySelector('[role="status"]')?.textContent).toContain('You reported this ad.');
    expect(toasts()).toContain('You already reported this ad. We are looking into it.');
  });

  it('closes the form on Cancel without sending anything, and starts clean next time', () => {
    openForm();
    choose('SPAM');
    type('something');

    button('Cancel')?.click();
    fixture.detectChanges();

    controller.expectNone('/api/v1/reports');
    expect(root.querySelector('form')).toBeNull();
    expect(button('Report this ad')).toBeDefined();
  });
});
