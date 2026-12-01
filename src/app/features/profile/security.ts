import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ApiError, toApiError } from '../../core/models/api-error';
import { TwoStepSetup, TwoStepStatus } from '../../core/models/two-step';
import { Toasts } from '../../core/notifications/toasts';
import { TwoStepApi } from '../../core/services/two-step-api';
import { ProfileNav } from './profile-nav';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly status: TwoStepStatus }
  | { readonly kind: 'error'; readonly error: ApiError };

/** What the person is doing right now; one panel is open at a time. */
type Panel =
  | 'none'
  | 'password' // asking for the password before making a secret
  | 'scan' // the key is on screen, waiting for the first code
  | 'codes' // the recovery codes are on screen, once
  | 'disable'
  | 'regenerate';

const OTPAUTH_PREFIX = 'otpauth://totp/';
/** Below this many unused recovery codes the page asks for new ones. */
const FEW_CODES = 3;

/**
 * Two-step sign-in: a code from an authenticator app after the password. Setting it up is two steps so that a mistyped key can never lock the
 * owner out: the key is shown once and protects nothing until a right code has been typed. The recovery codes are shown once too (the server
 * keeps only hashes). Turning it off, or making new recovery codes, needs the password <em>and</em> a code, so a stolen session cannot do it.
 */
@Component({
  selector: 'app-security',
  imports: [ReactiveFormsModule, ProfileNav],
  template: `
    <section class="container-page py-10 sm:py-14">
      <div class="mx-auto w-full max-w-xl">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Your account</h1>
        <app-profile-nav class="mt-4" />

        <div class="card mt-6 space-y-5 p-6 sm:p-8">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-lg font-semibold text-slate-900">Two-step sign-in</h2>
            @if (state(); as current) {
              @if (current.kind === 'ready') {
                <span
                  class="badge"
                  [class]="current.status.enabled ? 'badge-success' : 'badge-neutral'"
                >
                  {{ current.status.enabled ? 'On' : 'Off' }}
                </span>
              }
            }
          </div>

          @switch (state().kind) {
            @case ('loading') {
              <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading">
                <div class="skeleton h-5 w-3/4"></div>
                <div class="skeleton h-10 w-40"></div>
              </div>
            }
            @case ('error') {
              <div
                class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
                role="alert"
              >
                {{ loadError() }}
                <button type="button" class="btn btn-secondary mt-3 block" (click)="load()">
                  Try again
                </button>
              </div>
            }
            @default {
              @let status = readyStatus();
              @if (status) {
                <p class="text-sm text-slate-600">
                  After your password, ResaleMarket asks for a 6-digit code from an app on your
                  phone. Even somebody who learns your password cannot sign in without your phone.
                </p>

                @if (status.required && !status.enabled) {
                  <div
                    class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                    role="status"
                  >
                    As an administrator you must turn this on before you can use the administration
                    area.
                  </div>
                }

                @if (submitError(); as message) {
                  <div
                    class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
                    role="alert"
                  >
                    {{ message }}
                  </div>
                }

                @switch (panel()) {
                  @case ('none') {
                    @if (status.enabled) {
                      <p class="text-sm text-slate-700">
                        You have
                        <strong>{{ status.recoveryCodesLeft }}</strong>
                        unused recovery
                        {{ status.recoveryCodesLeft === 1 ? 'code' : 'codes' }}.
                        @if (status.recoveryCodesLeft <= fewCodes) {
                          <span class="font-medium text-amber-900">
                            Make new ones soon, so you are never locked out.
                          </span>
                        }
                      </p>
                      <div class="flex flex-wrap gap-2">
                        <button
                          type="button"
                          class="btn btn-secondary"
                          (click)="open('regenerate')"
                        >
                          New recovery codes
                        </button>
                        <button type="button" class="btn btn-secondary" (click)="open('disable')">
                          Turn off
                        </button>
                      </div>
                    } @else {
                      <button type="button" class="btn btn-primary" (click)="open('password')">
                        Set up two-step sign-in
                      </button>
                    }
                  }

                  @case ('password') {
                    <form
                      [formGroup]="passwordForm"
                      (ngSubmit)="start()"
                      novalidate
                      class="space-y-4"
                    >
                      <div>
                        <label class="field-label" for="two-step-start-password">
                          Your password
                        </label>
                        <input
                          id="two-step-start-password"
                          type="password"
                          class="field-input"
                          formControlName="currentPassword"
                          autocomplete="current-password"
                          aria-required="true"
                          aria-describedby="two-step-start-password-error"
                          [attr.aria-invalid]="errorOf('currentPassword') ? 'true' : null"
                        />
                        <p
                          id="two-step-start-password-error"
                          class="field-error"
                          [hidden]="!errorOf('currentPassword')"
                        >
                          {{ errorOf('currentPassword') }}
                        </p>
                      </div>
                      <div class="flex flex-wrap gap-2">
                        <button type="submit" class="btn btn-primary" [disabled]="working()">
                          {{ working() ? 'Checking…' : 'Continue' }}
                        </button>
                        <button
                          type="button"
                          class="btn btn-secondary"
                          [disabled]="working()"
                          (click)="close()"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  }

                  @case ('scan') {
                    @if (setupData(); as setup) {
                      <ol class="list-decimal space-y-3 pl-5 text-sm text-slate-700">
                        <li>
                          Install an authenticator app on your phone, such as Google Authenticator,
                          Microsoft Authenticator, 2FAS or Aegis.
                        </li>
                        <li>
                          In the app choose <em>Add account</em> and then
                          <em>Enter a setup key</em>. Type this key (spaces do not matter):
                          <p
                            class="mt-2 rounded-lg bg-slate-100 px-3 py-2 font-mono text-base tracking-wider break-all text-slate-900 select-all"
                            data-test="setup-key"
                          >
                            {{ groupedKey() }}
                          </p>
                          @if (setupLink(); as link) {
                            <p class="mt-2">
                              On the same phone you can
                              <a
                                [href]="link"
                                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                                >open it in your authenticator app</a
                              >
                              instead.
                            </p>
                          }
                        </li>
                        <li>Type the 6-digit code the app now shows for ResaleMarket.</li>
                      </ol>
                      <form
                        [formGroup]="codeForm"
                        (ngSubmit)="enable()"
                        novalidate
                        class="space-y-4"
                      >
                        <div>
                          <label class="field-label" for="two-step-code">Code from the app</label>
                          <input
                            id="two-step-code"
                            type="text"
                            inputmode="numeric"
                            class="field-input"
                            formControlName="code"
                            autocomplete="one-time-code"
                            spellcheck="false"
                            aria-required="true"
                            aria-describedby="two-step-code-error"
                            [attr.aria-invalid]="errorOf('code') ? 'true' : null"
                          />
                          <p
                            id="two-step-code-error"
                            class="field-error"
                            [hidden]="!errorOf('code')"
                          >
                            {{ errorOf('code') }}
                          </p>
                        </div>
                        <div class="flex flex-wrap gap-2">
                          <button type="submit" class="btn btn-primary" [disabled]="working()">
                            {{ working() ? 'Checking…' : 'Turn on' }}
                          </button>
                          <button
                            type="button"
                            class="btn btn-secondary"
                            [disabled]="working()"
                            (click)="close()"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    }
                  }

                  @case ('codes') {
                    <div class="space-y-4">
                      <div
                        class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                        role="status"
                      >
                        <strong>Save these recovery codes now.</strong> Each one lets you sign in
                        once if you lose your phone. They are shown only this once and cannot be
                        shown again.
                      </div>
                      <ul
                        class="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-4 font-mono text-base tracking-wider text-slate-900"
                        aria-label="Recovery codes"
                        data-test="recovery-codes"
                      >
                        @for (code of recoveryCodes(); track code) {
                          <li class="select-all">{{ code }}</li>
                        }
                      </ul>
                      <div class="flex flex-wrap gap-2">
                        <button type="button" class="btn btn-secondary" (click)="copy()">
                          Copy
                        </button>
                        <button type="button" class="btn btn-secondary" (click)="download()">
                          Download
                        </button>
                      </div>
                      <label class="flex items-start gap-3 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          class="mt-1 size-4 rounded border-slate-400"
                          [checked]="saved()"
                          (change)="saved.set(!saved())"
                        />
                        I have saved my recovery codes somewhere safe.
                      </label>
                      <button
                        type="button"
                        class="btn btn-primary"
                        [disabled]="!saved()"
                        (click)="finish()"
                      >
                        Done
                      </button>
                    </div>
                  }

                  @default {
                    <!-- disable / regenerate: the password and a code -->
                    <form
                      [formGroup]="protectedForm"
                      (ngSubmit)="confirmProtected()"
                      novalidate
                      class="space-y-4"
                    >
                      <p class="text-sm text-slate-700">
                        @if (panel() === 'disable') {
                          Turning it off means a password alone signs in again.
                        } @else {
                          New codes replace the old ones, which stop working.
                        }
                        Enter your password and a code from your app (or an unused recovery code).
                      </p>
                      <div>
                        <label class="field-label" for="two-step-protected-password">
                          Your password
                        </label>
                        <input
                          id="two-step-protected-password"
                          type="password"
                          class="field-input"
                          formControlName="currentPassword"
                          autocomplete="current-password"
                          aria-required="true"
                          aria-describedby="two-step-protected-password-error"
                          [attr.aria-invalid]="errorOf('currentPassword') ? 'true' : null"
                        />
                        <p
                          id="two-step-protected-password-error"
                          class="field-error"
                          [hidden]="!errorOf('currentPassword')"
                        >
                          {{ errorOf('currentPassword') }}
                        </p>
                      </div>
                      <div>
                        <label class="field-label" for="two-step-protected-code">Code</label>
                        <input
                          id="two-step-protected-code"
                          type="text"
                          class="field-input"
                          formControlName="code"
                          autocomplete="one-time-code"
                          autocapitalize="none"
                          spellcheck="false"
                          aria-required="true"
                          aria-describedby="two-step-protected-code-error"
                          [attr.aria-invalid]="errorOf('code') ? 'true' : null"
                        />
                        <p
                          id="two-step-protected-code-error"
                          class="field-error"
                          [hidden]="!errorOf('code')"
                        >
                          {{ errorOf('code') }}
                        </p>
                      </div>
                      <div class="flex flex-wrap gap-2">
                        <button type="submit" class="btn btn-primary" [disabled]="working()">
                          @if (panel() === 'disable') {
                            {{ working() ? 'Turning off…' : 'Turn off two-step sign-in' }}
                          } @else {
                            {{ working() ? 'Making codes…' : 'Make new recovery codes' }}
                          }
                        </button>
                        <button
                          type="button"
                          class="btn btn-secondary"
                          [disabled]="working()"
                          (click)="close()"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  }
                }
              }
            }
          }
        </div>
      </div>
    </section>
  `,
})
export class Security {
  private readonly api = inject(TwoStepApi);
  private readonly toasts = inject(Toasts);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly fewCodes = FEW_CODES;

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly panel = signal<Panel>('none');
  protected readonly working = signal(false);
  /** A problem that is not one field's: a rate limit, a lost connection, a conflict. */
  protected readonly submitError = signal<string | null>(null);
  private readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  protected readonly setupData = signal<TwoStepSetup | null>(null);
  protected readonly recoveryCodes = signal<readonly string[]>([]);
  protected readonly saved = signal(false);

  protected readonly passwordForm = inject(NonNullableFormBuilder).group({
    currentPassword: ['', [Validators.required]],
  });
  protected readonly codeForm = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required]],
  });
  protected readonly protectedForm = inject(NonNullableFormBuilder).group({
    currentPassword: ['', [Validators.required]],
    code: ['', [Validators.required]],
  });

  protected readonly readyStatus = computed(() => {
    const current = this.state();
    return current.kind === 'ready' ? current.status : null;
  });
  protected readonly loadError = computed(() => {
    const current = this.state();
    return current.kind === 'error' ? current.error.message : '';
  });

  /** The key in groups of four, which is easier to read and type; the server ignores the spaces. */
  protected readonly groupedKey = computed(
    () =>
      this.setupData()
        ?.secret.match(/.{1,4}/g)
        ?.join(' ') ?? '',
  );

  /** The `otpauth://` link for an authenticator on the same phone. Only ever built from what our own server sent, and only for that scheme. */
  protected readonly setupLink = computed<SafeUrl | null>(() => {
    const uri = this.setupData()?.otpauthUri;
    return uri?.startsWith(OTPAUTH_PREFIX) ? this.sanitizer.bypassSecurityTrustUrl(uri) : null;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set({ kind: 'loading' });
    this.api
      .status()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => this.state.set({ kind: 'ready', status }),
        error: (error: unknown) => this.state.set({ kind: 'error', error: toApiError(error) }),
      });
  }

  /** What to show under a field: the server's word, or that it is empty once a submit was tried. */
  protected errorOf(field: 'currentPassword' | 'code'): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  protected open(panel: Exclude<Panel, 'none' | 'scan' | 'codes'>): void {
    this.reset();
    this.panel.set(panel);
    this.focusAfterRender(
      panel === 'password' ? '#two-step-start-password' : '#two-step-protected-password',
    );
  }

  protected close(): void {
    this.reset();
    this.panel.set('none');
    this.setupData.set(null);
  }

  /** The password is right: a key is made and shown (once). */
  protected start(): void {
    const password = this.passwordForm.controls.currentPassword.value;
    if (this.working() || !this.requireFilled([['currentPassword', password]])) {
      return;
    }
    this.begin();
    this.api
      .setup(password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (setup) => {
          this.working.set(false);
          this.passwordForm.reset();
          this.setupData.set(setup);
          this.panel.set('scan');
          this.focusAfterRender('#two-step-code');
        },
        error: (error: unknown) => this.fail(toApiError(error)),
      });
  }

  /** A right code from the app: it is in force, and the recovery codes appear. */
  protected enable(): void {
    const code = this.codeForm.controls.code.value.trim();
    if (this.working() || !this.requireFilled([['code', code]])) {
      return;
    }
    this.begin();
    this.api
      .enable(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.working.set(false);
          this.codeForm.reset();
          this.setupData.set(null);
          this.showRecoveryCodes(result.recoveryCodes);
          this.toasts.success('Two-step sign-in is on.');
        },
        error: (error: unknown) => this.fail(toApiError(error)),
      });
  }

  /** Turning it off, or making new recovery codes: the password and a code. */
  protected confirmProtected(): void {
    const { currentPassword, code } = this.protectedForm.getRawValue();
    if (
      this.working() ||
      !this.requireFilled([
        ['currentPassword', currentPassword],
        ['code', code.trim()],
      ])
    ) {
      return;
    }
    const request = { currentPassword, code: code.trim() };
    const turningOff = this.panel() === 'disable';
    this.begin();
    if (turningOff) {
      this.api
        .disable(request)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.protectedForm.reset();
            this.close();
            this.toasts.success('Two-step sign-in is off.');
            this.load();
          },
          error: (error: unknown) => this.fail(toApiError(error)),
        });
    } else {
      this.api
        .newRecoveryCodes(request)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (result) => {
            this.protectedForm.reset();
            this.showRecoveryCodes(result.recoveryCodes);
          },
          error: (error: unknown) => this.fail(toApiError(error)),
        });
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.recoveryCodes().join('\n'));
      this.toasts.success('Recovery codes copied.');
    } catch {
      this.toasts.error('Could not copy. Select the codes and copy them by hand.');
    }
  }

  protected download(): void {
    try {
      const text = `ResaleMarket recovery codes\nEach code works once.\n\n${this.recoveryCodes().join('\n')}\n`;
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'resalemarket-recovery-codes.txt';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.toasts.error('Could not save the file. Copy the codes by hand instead.');
    }
  }

  /** The codes have been saved: they leave the screen for good. */
  protected finish(): void {
    this.recoveryCodes.set([]);
    this.saved.set(false);
    this.panel.set('none');
    this.load();
  }

  // ------------------------------------------------------------------------------------------------------------ helpers

  private showRecoveryCodes(codes: readonly string[]): void {
    this.working.set(false);
    this.recoveryCodes.set(codes);
    this.saved.set(false);
    this.panel.set('codes');
  }

  private begin(): void {
    this.working.set(true);
    this.submitError.set(null);
    this.fieldErrors.set({});
  }

  /** Marks the empty ones; true when every one has something in it. */
  private requireFilled(
    fields: ReadonlyArray<readonly ['currentPassword' | 'code', string]>,
  ): boolean {
    const missing: Record<string, string> = {};
    for (const [field, value] of fields) {
      if (value === '') {
        missing[field] = field === 'code' ? 'Enter the code.' : 'Enter your password.';
      }
    }
    this.fieldErrors.set(missing);
    if (Object.keys(missing).length > 0) {
      this.focusAfterRender(this.firstFieldId(Object.keys(missing)[0]));
      return false;
    }
    return true;
  }

  private fail(error: ApiError): void {
    this.working.set(false);
    const found: Record<string, string> = {};
    for (const field of ['currentPassword', 'code']) {
      const message = error.fieldMessage(field);
      if (message) {
        found[field] = message;
      }
    }
    this.fieldErrors.set(found);
    if (Object.keys(found).length > 0) {
      this.submitError.set(null);
      this.focusAfterRender(this.firstFieldId(Object.keys(found)[0]));
      return;
    }
    this.submitError.set(error.message);
  }

  private reset(): void {
    this.submitError.set(null);
    this.fieldErrors.set({});
    this.working.set(false);
  }

  /** The id of the field in the panel that is open. */
  private firstFieldId(field: string): string {
    switch (this.panel()) {
      case 'password':
        return '#two-step-start-password';
      case 'scan':
        return '#two-step-code';
      default:
        return field === 'code' ? '#two-step-protected-code' : '#two-step-protected-password';
    }
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
