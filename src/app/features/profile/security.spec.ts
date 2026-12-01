import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { TwoStepStatus } from '../../core/models/two-step';
import { Toasts } from '../../core/notifications/toasts';
import { Security } from './security';

const STATUS_URL = '/api/v1/users/me/two-step';

const off: TwoStepStatus = { enabled: false, recoveryCodesLeft: 0, required: false };
const on: TwoStepStatus = { enabled: true, recoveryCodesLeft: 10, required: false };

const setup = {
  secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  otpauthUri:
    'otpauth://totp/ResaleMarket:sita%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=ResaleMarket',
};
const codes = ['ABCDE-FGHJK', 'LMNPQ-RSTUV'];

function problem(status: number, detail: string, field?: string, fieldMessage?: string) {
  return [
    {
      title: 'Error',
      status,
      detail,
      ...(field ? { code: 'VALIDATION_FAILED', errors: [{ field, message: fieldMessage }] } : {}),
    },
    { status, statusText: 'Error' },
  ] as const;
}

describe('Security', () => {
  let fixture: ComponentFixture<Security>;
  let controller: HttpTestingController;
  let root: HTMLElement;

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

  function load(status: TwoStepStatus): void {
    controller.expectOne(STATUS_URL).flush(status);
    fixture.detectChanges();
  }

  /** From "off" to the key being on screen. */
  function reachScan(): void {
    load(off);
    button('Set up two-step sign-in')?.click();
    fixture.detectChanges();
    type('two-step-start-password', 'correct horse');
    button('Continue')?.click();
    controller.expectOne(`${STATUS_URL}/setup`).flush(setup);
    fixture.detectChanges();
  }

  /** From the key being on screen to the recovery codes being shown. */
  function reachCodes(): void {
    reachScan();
    type('two-step-code', '123456');
    button('Turn on')?.click();
    controller.expectOne(`${STATUS_URL}/enable`).flush({ recoveryCodes: codes });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Security],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Security);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  it('shows placeholders while the status loads', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    load(off);
  });

  it('says so, and offers to try again, when the status cannot be loaded', () => {
    controller.expectOne(STATUS_URL).flush(...problem(500, 'Something went wrong.'));
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong.');
    button('Try again')?.click();
    load(on);
    expect(text(root.querySelector('.badge'))).toBe('On');
  });

  it('offers the setup while it is off, with the account navigation above', () => {
    load(off);

    expect(text(root.querySelector('.badge'))).toBe('Off');
    expect(root.querySelector('nav[aria-label="Account"]')).not.toBeNull();
    expect(button('Set up two-step sign-in')).toBeDefined();
    expect(button('Turn off')).toBeUndefined();
  });

  it('tells an administrator why it matters', () => {
    load({ enabled: false, recoveryCodesLeft: 0, required: true });

    expect(text(root.querySelector('[role="status"]'))).toContain(
      'As an administrator you must turn this on',
    );
  });

  describe('setting it up', () => {
    it('needs the password before anything is made', () => {
      load(off);
      button('Set up two-step sign-in')?.click();
      fixture.detectChanges();

      button('Continue')?.click();
      fixture.detectChanges();

      expect(text(root.querySelector('#two-step-start-password-error'))).toBe(
        'Enter your password.',
      );
      expect(document.activeElement).toBe(field('two-step-start-password'));
      controller.expectNone(`${STATUS_URL}/setup`);
    });

    it('shows the key in groups, once, and a link for an app on the same phone', () => {
      reachScan();

      expect(text(root.querySelector('[data-test="setup-key"]'))).toBe(
        'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP',
      );
      const link = root.querySelector<HTMLAnchorElement>('a[href^="otpauth://"]');
      expect(link?.getAttribute('href')).toBe(setup.otpauthUri);
      expect(document.activeElement).toBe(field('two-step-code'));
      expect(field('two-step-start-password')).toBeNull();
    });

    it('sends the password exactly as typed', () => {
      load(off);
      button('Set up two-step sign-in')?.click();
      fixture.detectChanges();
      type('two-step-start-password', ' pass word ');
      button('Continue')?.click();

      const request = controller.expectOne(`${STATUS_URL}/setup`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ currentPassword: ' pass word ' });
      request.flush(setup);
    });

    it('shows a wrong password next to its field and makes no key', () => {
      load(off);
      button('Set up two-step sign-in')?.click();
      fixture.detectChanges();
      type('two-step-start-password', 'wrong');
      button('Continue')?.click();

      controller
        .expectOne(`${STATUS_URL}/setup`)
        .flush(
          ...problem(400, 'Invalid.', 'currentPassword', 'This is not your current password.'),
        );
      fixture.detectChanges();

      expect(text(root.querySelector('#two-step-start-password-error'))).toBe(
        'This is not your current password.',
      );
      expect(root.querySelector('[data-test="setup-key"]')).toBeNull();
      expect(button('Continue')?.disabled).toBe(false);
    });

    it('turns it on with a right code and shows the recovery codes once', () => {
      reachScan();
      type('two-step-code', ' 123456 ');
      button('Turn on')?.click();

      const request = controller.expectOne(`${STATUS_URL}/enable`);
      expect(request.request.body).toEqual({ code: '123456' });
      request.flush({ recoveryCodes: codes });
      fixture.detectChanges();

      expect(root.querySelectorAll('[data-test="recovery-codes"] li').length).toBe(2);
      expect(text(root.querySelector('[data-test="recovery-codes"]'))).toContain('ABCDE-FGHJK');
      expect(toasts()).toContain('Two-step sign-in is on.');
      expect(root.querySelector('[data-test="setup-key"]')).toBeNull();
    });

    it('shows a wrong code next to its field and keeps the key on screen', () => {
      reachScan();
      type('two-step-code', '000000');
      button('Turn on')?.click();

      controller
        .expectOne(`${STATUS_URL}/enable`)
        .flush(...problem(400, 'Invalid.', 'code', 'That code is not right.'));
      fixture.detectChanges();

      expect(text(root.querySelector('#two-step-code-error'))).toBe('That code is not right.');
      expect(root.querySelector('[data-test="setup-key"]')).not.toBeNull();
      expect(document.activeElement).toBe(field('two-step-code'));
    });

    it('does not let the codes go until they are saved, then forgets them and reloads the status', () => {
      reachCodes();

      expect(button('Done')?.disabled).toBe(true);
      root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
      fixture.detectChanges();
      expect(button('Done')?.disabled).toBe(false);

      button('Done')?.click();
      fixture.detectChanges();
      expect(root.querySelector('[data-test="recovery-codes"]')).toBeNull();
      load(on);
      expect(text(root.querySelector('.badge'))).toBe('On');
      expect(text(root)).toContain('10 unused recovery codes');
    });

    it('copies the codes to the clipboard', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      reachCodes();

      button('Copy')?.click();
      await fixture.whenStable();

      expect(writeText).toHaveBeenCalledWith('ABCDE-FGHJK\nLMNPQ-RSTUV');
      expect(toasts()).toContain('Recovery codes copied.');
    });

    it('says so when the clipboard is not available', async () => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
        configurable: true,
      });
      reachCodes();

      button('Copy')?.click();
      await fixture.whenStable();

      expect(toasts()).toContain('Could not copy. Select the codes and copy them by hand.');
    });

    it('can be cancelled at the key and leaves nothing behind', () => {
      reachScan();

      button('Cancel')?.click();
      fixture.detectChanges();

      expect(root.querySelector('[data-test="setup-key"]')).toBeNull();
      expect(button('Set up two-step sign-in')).toBeDefined();
    });
  });

  describe('when it is on', () => {
    it('shows how many recovery codes are left, and nudges when few are', () => {
      load({ enabled: true, recoveryCodesLeft: 2, required: false });

      expect(text(root)).toContain('2 unused recovery codes');
      expect(text(root)).toContain('Make new ones soon');
    });

    it('uses the singular for one code', () => {
      load({ enabled: true, recoveryCodesLeft: 1, required: false });

      expect(text(root)).toContain('1 unused recovery code.');
    });

    it('turns it off only with the password and a code', () => {
      load(on);
      button('Turn off')?.click();
      fixture.detectChanges();

      button('Turn off two-step sign-in')?.click();
      fixture.detectChanges();
      expect(text(root.querySelector('#two-step-protected-password-error'))).toBe(
        'Enter your password.',
      );
      controller.expectNone(`${STATUS_URL}/disable`);

      type('two-step-protected-password', 'correct horse');
      type('two-step-protected-code', ' ABCDE-FGHJK ');
      button('Turn off two-step sign-in')?.click();

      const request = controller.expectOne(`${STATUS_URL}/disable`);
      expect(request.request.body).toEqual({
        currentPassword: 'correct horse',
        code: 'ABCDE-FGHJK',
      });
      request.flush(null, { status: 204, statusText: 'No Content' });
      load(off);

      expect(toasts()).toContain('Two-step sign-in is off.');
      expect(text(root.querySelector('.badge'))).toBe('Off');
    });

    it('shows a wrong code when turning it off and leaves it on', () => {
      load(on);
      button('Turn off')?.click();
      fixture.detectChanges();
      type('two-step-protected-password', 'correct horse');
      type('two-step-protected-code', '000000');
      button('Turn off two-step sign-in')?.click();

      controller
        .expectOne(`${STATUS_URL}/disable`)
        .flush(...problem(400, 'Invalid.', 'code', 'That code is not right.'));
      fixture.detectChanges();

      expect(text(root.querySelector('#two-step-protected-code-error'))).toBe(
        'That code is not right.',
      );
      expect(text(root.querySelector('.badge'))).toBe('On');
    });

    it('makes new recovery codes and shows them once', () => {
      load(on);
      button('New recovery codes')?.click();
      fixture.detectChanges();
      type('two-step-protected-password', 'correct horse');
      type('two-step-protected-code', '123456');
      button('Make new recovery codes')?.click();

      const request = controller.expectOne(`${STATUS_URL}/recovery-codes`);
      expect(request.request.body).toEqual({ currentPassword: 'correct horse', code: '123456' });
      request.flush({ recoveryCodes: codes });
      fixture.detectChanges();

      expect(text(root.querySelector('[data-test="recovery-codes"]'))).toContain('LMNPQ-RSTUV');
    });

    it('says what went wrong when it is refused for another reason, such as too many tries', () => {
      load(on);
      button('Turn off')?.click();
      fixture.detectChanges();
      type('two-step-protected-password', 'correct horse');
      type('two-step-protected-code', '123456');
      button('Turn off two-step sign-in')?.click();

      controller
        .expectOne(`${STATUS_URL}/disable`)
        .flush(...problem(429, 'Too many attempts. Try again in 12 minutes.'));
      fixture.detectChanges();

      expect(root.querySelector('[role="alert"]')?.textContent).toContain('Too many attempts');
      expect(button('Turn off two-step sign-in')?.disabled).toBe(false);
    });
  });
});
