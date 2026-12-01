import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { Toasts } from '../../core/notifications/toasts';
import { YourData } from './your-data';

const STATUS_URL = '/api/v1/users/me/two-step';
const EXPORT_URL = '/api/v1/users/me/export';
const DELETE_URL = '/api/v1/users/me/delete';

describe('YourData', () => {
  let fixture: ComponentFixture<YourData>;
  let controller: HttpTestingController;
  let root: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;
  const logout = vi.fn(() => of(undefined));
  const admin = signal(false);

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      text(b).includes(label),
    );
  const field = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`) as HTMLInputElement;
  const toasts = () =>
    TestBed.inject(Toasts)
      .list()
      .map((toast) => toast.message);

  function type(id: string, value: string): void {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
  }

  function tick(id: string, checked = true): void {
    field(id).checked = checked;
    field(id).dispatchEvent(new Event('change'));
  }

  /** The page, with the two-step status answered. */
  function open(twoStepOn: boolean): void {
    controller
      .expectOne(STATUS_URL)
      .flush({ enabled: twoStepOn, recoveryCodesLeft: 0, required: false });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    logout.mockClear();
    admin.set(false);
    await TestBed.configureTestingModule({
      imports: [YourData],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { isAdmin: admin, logout } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(YourData);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  describe('download', () => {
    it('asks for the copy and offers the browser a file', () => {
      open(false);
      const createObjectURL = vi.fn(() => 'blob:copy');
      const revokeObjectURL = vi.fn();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      button('Download my data')?.click();
      fixture.detectChanges();
      expect(button('Preparing…')?.disabled).toBe(true);
      controller.expectOne(EXPORT_URL).flush({ account: { email: 'sita@example.com' } });
      fixture.detectChanges();

      expect(createObjectURL).toHaveBeenCalledOnce();
      const blob = (createObjectURL.mock.calls as unknown as Blob[][])[0][0];
      expect(blob.type).toBe('application/json');
      expect(click).toHaveBeenCalledOnce();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:copy');
      expect(toasts()).toContain('Your data was downloaded.');
      expect(button('Download my data')?.disabled).toBe(false);
      click.mockRestore();
    });

    it('says what went wrong, for example after too many downloads', () => {
      open(false);
      button('Download my data')?.click();

      controller
        .expectOne(EXPORT_URL)
        .flush(
          {
            title: 'Too Many Requests',
            status: 429,
            detail: 'Too many attempts. Try again in 40 minutes.',
          },
          { status: 429, statusText: 'x' },
        );
      fixture.detectChanges();

      expect(root.querySelector('[role="alert"]')?.textContent).toContain('Too many attempts');
      expect(button('Download my data')?.disabled).toBe(false);
    });

    it('ignores a second click while the copy is being prepared', () => {
      open(false);
      button('Download my data')?.click();
      button('Download my data')?.click();

      controller.expectOne(EXPORT_URL).flush({});
    });
  });

  describe('deleting the account', () => {
    it('says what is removed and what stays, and asks nothing until the person decides to go on', () => {
      open(false);

      expect(text(root)).toContain('This cannot be undone.');
      expect(text(root)).toContain('photos and descriptions are deleted');
      expect(text(root)).toContain('messages you sent stay');
      expect(field('delete-password')).toBeNull();
      expect(button('Delete my account…')).toBeDefined();
    });

    it('needs the password and the confirmation tick, and sends nothing without them', () => {
      open(false);
      button('Delete my account…')?.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(field('delete-password'));

      button('Delete my account for good')?.click();
      fixture.detectChanges();

      expect(text(root.querySelector('#delete-password-error'))).toBe('Enter your password.');
      expect(text(root.querySelector('#delete-understand-error'))).toBe(
        'Tick the box to confirm that you understand.',
      );
      expect(field('delete-code')).toBeNull();
      controller.expectNone(DELETE_URL);
    });

    it('deletes, signs out here too and goes home', () => {
      open(false);
      button('Delete my account…')?.click();
      fixture.detectChanges();
      type('delete-password', ' pass word ');
      tick('delete-understand');

      button('Delete my account for good')?.click();
      fixture.detectChanges();
      expect(button('Deleting…')?.disabled).toBe(true);
      const request = controller.expectOne(DELETE_URL);
      expect(request.request.body).toEqual({ currentPassword: ' pass word ', code: null });
      request.flush(null, { status: 204, statusText: 'No Content' });

      expect(logout).toHaveBeenCalledOnce();
      expect(navigate).toHaveBeenCalledWith('/');
      expect(toasts()).toContain('Your account was deleted.');
    });

    it('also needs a code when two-step sign-in is on', () => {
      open(true);
      button('Delete my account…')?.click();
      fixture.detectChanges();
      type('delete-password', 'correct horse');
      tick('delete-understand');

      button('Delete my account for good')?.click();
      fixture.detectChanges();
      expect(text(root.querySelector('#delete-code-error'))).toBe(
        'Enter the code from your authenticator app.',
      );
      expect(document.activeElement).toBe(field('delete-code'));
      controller.expectNone(DELETE_URL);

      type('delete-code', ' 123456 ');
      button('Delete my account for good')?.click();
      const request = controller.expectOne(DELETE_URL);
      expect(request.request.body).toEqual({ currentPassword: 'correct horse', code: '123456' });
      request.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('shows a wrong password next to its field and deletes nothing', () => {
      open(false);
      button('Delete my account…')?.click();
      fixture.detectChanges();
      type('delete-password', 'wrong');
      tick('delete-understand');
      button('Delete my account for good')?.click();

      controller.expectOne(DELETE_URL).flush(
        {
          title: 'Bad Request',
          status: 400,
          detail: 'Invalid.',
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'currentPassword', message: 'This is not your current password.' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();

      expect(text(root.querySelector('#delete-password-error'))).toBe(
        'This is not your current password.',
      );
      expect(document.activeElement).toBe(field('delete-password'));
      expect(logout).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(button('Delete my account for good')?.disabled).toBe(false);
    });

    it('can be cancelled and starts again empty', () => {
      open(false);
      button('Delete my account…')?.click();
      fixture.detectChanges();
      type('delete-password', 'correct horse');

      button('Cancel')?.click();
      fixture.detectChanges();
      expect(field('delete-password')).toBeNull();

      button('Delete my account…')?.click();
      fixture.detectChanges();
      expect(field('delete-password').value).toBe('');
    });

    it('sends an administrator to another administrator instead of offering the form', () => {
      admin.set(true);
      open(false);

      expect(root.querySelector('[role="status"]')?.textContent).toContain(
        'Ask another administrator',
      );
      expect(button('Delete my account…')).toBeUndefined();
    });
  });
});
