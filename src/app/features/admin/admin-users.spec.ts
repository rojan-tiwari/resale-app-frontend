import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { adminUser } from '../../testing/admin-fixtures';
import { pageOf } from '../../testing/listing-fixtures';
import { AdminUsers } from './admin-users';

describe('AdminUsers', () => {
  let fixture: ComponentFixture<AdminUsers>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const url = (query = '', page = 0) =>
    `/api/v1/admin/users?${query}${query ? '&' : ''}page=${page}&size=20`;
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminUsers],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { user: signal({ id: 'me' }) } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsers);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(users = [adminUser()]): void {
    controller.expectOne(url()).flush(pageOf(users));
    fixture.detectChanges();
  }

  it('shows placeholders while the accounts load', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(url()).flush(pageOf([]));
  });

  it('says so when no account matches', () => {
    load([]);

    expect(root.textContent).toContain('No accounts found');
  });

  it('shows who each account is, its standing, and how active it is', () => {
    load([
      adminUser({
        displayName: 'Sita Sharma',
        email: 'sita.sharma@example.com',
        liveListings: 2,
        totalListings: 5,
      }),
    ]);

    const [row] = rows();
    expect(text(row.querySelector('h3'))).toContain('Sita Sharma');
    expect(text(row.querySelector('.badge-success'))).toBe('Active');
    expect(text(row)).toContain('sita.sharma@example.com');
    expect(text(row)).toContain('2 live of 5 ads');
    expect(text(row)).toContain('Last sign-in');
    expect(text(root.querySelector('p.text-sm.text-slate-600'))).toBe('1 account');
  });

  it('says when somebody has never signed in, and uses the singular for one ad', () => {
    load([adminUser({ lastLoginAt: null, liveListings: 1, totalListings: 1 })]);

    expect(text(rows()[0])).toContain('Has not signed in');
    expect(text(rows()[0])).toContain('1 live of 1 ad');
  });

  it('marks administrators and the signed-in person, with words', () => {
    load([
      adminUser({ id: 'me', roles: ['ROLE_ADMIN', 'ROLE_USER'], displayName: 'The Boss' }),
      adminUser({ id: 'u-2', roles: ['ROLE_ADMIN', 'ROLE_USER'] }),
    ]);

    const [mine, other] = rows();
    expect(text(mine.querySelector('h3'))).toContain('Administrator');
    expect(text(mine.querySelector('h3'))).toContain('You');
    expect(text(other.querySelector('h3'))).toContain('Administrator');
    expect(text(other.querySelector('h3'))).not.toContain('You');
  });

  it('links every account to its ads', () => {
    load([adminUser({ id: 'u-7', displayName: 'Ram Thapa' })]);

    const link = rows()[0].querySelector<HTMLAnchorElement>('a[aria-label="Ads of Ram Thapa"]');
    expect(link?.getAttribute('href')).toBe('/admin/listings?seller=u-7');
  });

  describe('who may be suspended', () => {
    it('offers "Suspend" for an active member', () => {
      load();

      expect(button('Suspend Sita Sharma')).toBeDefined();
      expect(button('Reactivate')).toBeUndefined();
    });

    it('offers it for no administrator and not for oneself', () => {
      load([
        adminUser({ id: 'u-9', roles: ['ROLE_ADMIN'] }),
        adminUser({ id: 'me', displayName: 'Me' }),
      ]);

      expect(button('Suspend')).toBeUndefined();
    });

    it('offers "Reactivate" for a suspended account and shows why it was suspended', () => {
      load([
        adminUser({
          status: 'SUSPENDED',
          suspendedAt: '2026-11-28T10:00:00Z',
          suspensionReason: 'Repeated scam listings',
        }),
      ]);

      expect(button('Suspend')).toBeUndefined();
      expect(button('Reactivate Sita Sharma')).toBeDefined();
      expect(text(rows()[0].querySelector('.badge-danger'))).toBe('Suspended');
      expect(text(rows()[0])).toContain('Repeated scam listings');
    });

    it('offers nothing for a deleted account', () => {
      load([adminUser({ status: 'DELETED' })]);

      expect(button('Suspend')).toBeUndefined();
      expect(button('Reactivate')).toBeUndefined();
      expect(text(rows()[0].querySelector('.badge-neutral'))).toBe('Deleted');
    });
  });

  describe('suspending', () => {
    function openPanel(): HTMLTextAreaElement {
      load();
      button('Suspend Sita Sharma')?.click();
      fixture.detectChanges();
      return root.querySelector<HTMLTextAreaElement>('#reason-u-1')!;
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

    it('opens a form that asks why, with a label, a hint and a way to cancel', () => {
      const textarea = openPanel();

      expect(root.querySelector('label[for="reason-u-1"]')?.textContent).toContain(
        'Why is Sita Sharma being suspended?',
      );
      expect(textarea.getAttribute('maxlength')).toBe('500');
      expect(root.querySelector('#reason-hint-u-1')?.textContent).toContain('audit trail');

      button('Cancel')?.click();
      fixture.detectChanges();
      expect(root.querySelector('li form')).toBeNull();
    });

    it('refuses to send without a reason, and says so next to the field', () => {
      const textarea = openPanel();
      type(textarea, '   ');

      submit();
      fixture.detectChanges();

      controller.expectNone('/api/v1/admin/users/u-1/suspend');
      expect(root.querySelector('li form [role="alert"]')?.textContent).toContain(
        'Say why the account is suspended.',
      );
      expect(textarea.getAttribute('aria-invalid')).toBe('true');
    });

    it('sends the reason, shows the account as suspended and says so', () => {
      const textarea = openPanel();
      type(textarea, '  Repeated scam listings ');

      submit();
      fixture.detectChanges();
      expect(button('Suspending…')?.disabled).toBe(true);
      const request = controller.expectOne('/api/v1/admin/users/u-1/suspend');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ reason: 'Repeated scam listings' });
      request.flush(
        adminUser({
          status: 'SUSPENDED',
          suspendedAt: '2026-11-30T10:00:00Z',
          suspensionReason: 'Repeated scam listings',
        }),
      );
      fixture.detectChanges();

      expect(root.querySelector('li form')).toBeNull();
      expect(text(rows()[0].querySelector('.badge-danger'))).toBe('Suspended');
      expect(button('Reactivate Sita Sharma')).toBeDefined();
      expect(toasts()).toContain('Sita Sharma was suspended.');
    });

    it('sends it once, however often the form is submitted', () => {
      const textarea = openPanel();
      type(textarea, 'Spam');

      submit();
      submit();

      controller
        .expectOne('/api/v1/admin/users/u-1/suspend')
        .flush(adminUser({ status: 'SUSPENDED' }));
    });

    it('keeps a reason the server refuses next to its field and the form open', () => {
      const textarea = openPanel();
      type(textarea, 'x');

      submit();
      controller.expectOne('/api/v1/admin/users/u-1/suspend').flush(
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
      expect(button('Suspend account')?.disabled).toBe(false);
    });

    it('says what went wrong and shows the account as it is now when somebody else got there first', () => {
      const textarea = openPanel();
      type(textarea, 'Spam');

      submit();
      controller
        .expectOne('/api/v1/admin/users/u-1/suspend')
        .flush(
          { title: 'x', status: 409, detail: 'This account is already suspended.' },
          { status: 409, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(toasts()).toContain('This account is already suspended.');
      expect(root.querySelector('li form')).toBeNull();
      controller
        .expectOne(url())
        .flush(
          pageOf([
            adminUser({ status: 'SUSPENDED', suspensionReason: 'By another administrator' }),
          ]),
        );
      fixture.detectChanges();
      expect(text(rows()[0])).toContain('By another administrator');
    });
  });

  describe('reactivating', () => {
    const suspended = () =>
      adminUser({
        status: 'SUSPENDED',
        suspensionReason: 'Spam',
        suspendedAt: '2026-11-28T10:00:00Z',
      });

    it('asks first and does nothing when cancelled', () => {
      load([suspended()]);

      button('Reactivate Sita Sharma')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'Let Sita Sharma sign in again?',
      );

      button('Cancel')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('lifts the suspension once confirmed and shows the account as active', () => {
      load([suspended()]);
      button('Reactivate Sita Sharma')?.click();
      fixture.detectChanges();

      button('Yes, reactivate')?.click();
      const request = controller.expectOne('/api/v1/admin/users/u-1/reactivate');
      expect(request.request.method).toBe('POST');
      request.flush(adminUser());
      fixture.detectChanges();

      expect(text(rows()[0].querySelector('.badge-success'))).toBe('Active');
      expect(toasts()).toContain('Sita Sharma can sign in again.');
      expect(button('Suspend Sita Sharma')).toBeDefined();
    });

    it('says what went wrong when it cannot be done', () => {
      load([suspended()]);
      button('Reactivate Sita Sharma')?.click();
      fixture.detectChanges();

      button('Yes, reactivate')?.click();
      controller
        .expectOne('/api/v1/admin/users/u-1/reactivate')
        .flush(
          { title: 'x', status: 422, detail: 'A deleted account cannot be reactivated.' },
          { status: 422, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(toasts()).toContain('A deleted account cannot be reactivated.');
      controller.expectOne(url()).flush(pageOf([adminUser({ status: 'DELETED' })]));
    });
  });

  describe('giving and taking the administrator role', () => {
    it('offers "Make administrator" to an active member and "Remove administrator" to another administrator, never to oneself', () => {
      load([
        adminUser({ id: 'u-1', displayName: 'Sita Sharma' }),
        adminUser({ id: 'u-2', displayName: 'Ram Thapa', roles: ['ROLE_ADMIN', 'ROLE_USER'] }),
        adminUser({ id: 'me', displayName: 'The Boss', roles: ['ROLE_ADMIN', 'ROLE_USER'] }),
        adminUser({ id: 'u-4', displayName: 'Gone Away', status: 'SUSPENDED' }),
      ]);

      expect(button('Make Sita Sharma an administrator')).toBeDefined();
      expect(button('Remove the administrator role of Ram Thapa')).toBeDefined();
      expect(button('Make Ram Thapa an administrator')).toBeUndefined();
      expect(button('Remove the administrator role of The Boss')).toBeUndefined();
      expect(button('Make The Boss an administrator')).toBeUndefined();
      expect(button('Make Gone Away an administrator')).toBeUndefined();
    });

    it('asks first, says what it means, and does nothing when cancelled', () => {
      load([adminUser()]);

      button('Make Sita Sharma an administrator')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'Make Sita Sharma an administrator?',
      );
      controller.expectNone('/api/v1/admin/users/u-1/grant-admin');

      button('Cancel')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('makes the member an administrator once confirmed and shows the badge', () => {
      load([adminUser()]);
      button('Make Sita Sharma an administrator')?.click();
      fixture.detectChanges();

      button('Yes, make administrator')?.click();
      const request = controller.expectOne('/api/v1/admin/users/u-1/grant-admin');
      expect(request.request.method).toBe('POST');
      request.flush(adminUser({ roles: ['ROLE_ADMIN', 'ROLE_USER'] }));
      fixture.detectChanges();

      expect(text(rows()[0].querySelector('h3'))).toContain('Administrator');
      expect(toasts()).toContain('Sita Sharma is now an administrator.');
      expect(button('Remove the administrator role of Sita Sharma')).toBeDefined();
      expect(button('Make Sita Sharma an administrator')).toBeUndefined();
    });

    it('removes the role once confirmed', () => {
      load([adminUser({ roles: ['ROLE_ADMIN', 'ROLE_USER'] })]);
      button('Remove the administrator role of Sita Sharma')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'ends on their very next request',
      );

      button('Yes, remove the role')?.click();
      controller.expectOne('/api/v1/admin/users/u-1/revoke-admin').flush(adminUser());
      fixture.detectChanges();

      expect(toasts()).toContain('Sita Sharma is no longer an administrator.');
      expect(button('Make Sita Sharma an administrator')).toBeDefined();
    });

    it('says what went wrong when somebody else got there first', () => {
      load([adminUser()]);
      button('Make Sita Sharma an administrator')?.click();
      fixture.detectChanges();

      button('Yes, make administrator')?.click();
      controller
        .expectOne('/api/v1/admin/users/u-1/grant-admin')
        .flush(
          { title: 'x', status: 409, detail: 'This account is an administrator already.' },
          { status: 409, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(toasts()).toContain('This account is an administrator already.');
      expect(root.querySelector('[role="alertdialog"]')).toBeNull();
      controller
        .expectOne(url())
        .flush(pageOf([adminUser({ roles: ['ROLE_ADMIN', 'ROLE_USER'] })]));
    });
  });

  describe('resetting two-step sign-in', () => {
    it('is offered only for another account that uses two-step', () => {
      load([
        adminUser({ id: 'u-1', displayName: 'Sita Sharma', twoStepEnabled: true }),
        adminUser({ id: 'u-2', displayName: 'Ram Thapa' }),
        adminUser({ id: 'me', displayName: 'The Boss', twoStepEnabled: true }),
      ]);

      expect(button('Reset the two-step sign-in of Sita Sharma')).toBeDefined();
      expect(button('Reset the two-step sign-in of Ram Thapa')).toBeUndefined();
      expect(button('Reset the two-step sign-in of The Boss')).toBeUndefined();
      expect(text(rows()[0].querySelector('h3'))).toContain('Two-step');
      expect(text(rows()[1].querySelector('h3'))).not.toContain('Two-step');
    });

    it('asks first, then removes it and shows the badge gone', () => {
      load([adminUser({ twoStepEnabled: true })]);
      button('Reset the two-step sign-in of Sita Sharma')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain(
        'lost both their phone and their recovery codes',
      );
      controller.expectNone('/api/v1/admin/users/u-1/reset-two-step');

      button('Yes, reset two-step')?.click();
      const request = controller.expectOne('/api/v1/admin/users/u-1/reset-two-step');
      expect(request.request.method).toBe('POST');
      request.flush(adminUser({ twoStepEnabled: false }));
      fixture.detectChanges();

      expect(toasts()).toContain('The two-step sign-in of Sita Sharma was removed.');
      expect(text(rows()[0].querySelector('h3'))).not.toContain('Two-step');
    });
  });

  describe('searching and filtering', () => {
    it('searches when the form is submitted, from the first page, with the text trimmed', () => {
      load();
      const input = root.querySelector<HTMLInputElement>('#users-query')!;
      input.value = '  sita ';
      input.dispatchEvent(new Event('input'));

      root
        .querySelector<HTMLFormElement>('form[role="search"]')!
        .dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();

      controller.expectOne(url('query=sita')).flush(pageOf([]));
    });

    it('does not search while the text is only being typed', () => {
      load();
      const input = root.querySelector<HTMLInputElement>('#users-query')!;
      input.value = 'sita';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      controller.expectNone(url('query=sita'));
    });

    it('narrows by standing and by role, and clears a filter again', () => {
      load();
      const status = root.querySelector<HTMLSelectElement>('#users-status')!;
      status.value = 'SUSPENDED';
      status.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      controller.expectOne(url('status=SUSPENDED')).flush(pageOf([]));

      const role = root.querySelector<HTMLSelectElement>('#users-role')!;
      role.value = 'ADMINISTRATORS';
      role.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      controller.expectOne(url('status=SUSPENDED&role=ADMINISTRATORS')).flush(pageOf([]));

      status.value = '';
      status.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      controller.expectOne(url('role=ADMINISTRATORS')).flush(pageOf([]));
    });

    it('gives every control a label', () => {
      load();

      expect(root.querySelector('label[for="users-query"]')?.textContent).toContain(
        'Name, e-mail address or account id',
      );
      expect(root.querySelector('label[for="users-status"]')?.textContent?.trim()).toBe('Standing');
      expect(root.querySelector('label[for="users-role"]')?.textContent?.trim()).toBe('Role');
    });

    it('pages through many accounts', () => {
      controller
        .expectOne(url())
        .flush({ ...pageOf([adminUser()]), totalPages: 2, totalElements: 21 });
      fixture.detectChanges();

      button('Next')?.click();
      fixture.detectChanges();

      controller.expectOne(url('', 1)).flush({
        ...pageOf([adminUser({ id: 'u-2' })]),
        page: 1,
        totalPages: 2,
        totalElements: 21,
      });
    });
  });

  it('shows the reason and a way to try again when the accounts cannot be loaded', () => {
    controller
      .expectOne(url())
      .flush(
        { title: 'x', status: 403, detail: 'Access is denied.' },
        { status: 403, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Access is denied.');
    button('Try again')?.click();
    fixture.detectChanges();
    controller.expectOne(url()).flush(pageOf([adminUser()]));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
  });
});
