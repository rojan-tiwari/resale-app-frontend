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
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Toasts } from '../../core/notifications/toasts';
import { AccountApi } from '../../core/services/account-api';
import { TwoStepApi } from '../../core/services/two-step-api';
import { ProfileNav } from './profile-nav';

/**
 * What the person can take with them and what they can have erased: a copy of everything held about the account, and deleting the account. Deleting
 * needs the password (and a code when two-step sign-in is on), a tick that says it cannot be undone, and ends the session at once. An administrator is
 * told to ask another administrator to remove their role first (the server refuses it too).
 */
@Component({
  selector: 'app-your-data',
  imports: [ReactiveFormsModule, ProfileNav, RouterLink],
  template: `
    <section class="container-page py-10 sm:py-14">
      <div class="mx-auto w-full max-w-xl space-y-6">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Your account</h1>
          <app-profile-nav class="mt-4" />
        </div>

        <div class="card space-y-4 p-6 sm:p-8">
          <h2 class="text-lg font-semibold text-slate-900">Download your data</h2>
          <p class="text-sm text-slate-600">
            A file with everything held about your account: your details, your ads, what you saved,
            the messages you sent, your notices and your sign-ins. It never contains your password
            or any secret. See the
            <a
              routerLink="/privacy"
              class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
              >privacy notice</a
            >
            for what we keep and why.
          </p>
          @if (downloadError(); as message) {
            <div
              class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
              role="alert"
            >
              {{ message }}
            </div>
          }
          <button
            type="button"
            class="btn btn-secondary"
            [disabled]="downloading()"
            (click)="download()"
          >
            {{ downloading() ? 'Preparing…' : 'Download my data' }}
          </button>
        </div>

        <div class="card space-y-4 p-6 sm:p-8">
          <h2 class="text-lg font-semibold text-slate-900">Delete your account</h2>
          <p class="text-sm text-slate-700">This cannot be undone. When you delete your account:</p>
          <ul class="list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>you are signed out everywhere and nobody can sign in with it again;</li>
            <li>
              your name, number, text, place and e-mail address are removed, and the address can be
              used for a new account;
            </li>
            <li>your ads are taken down, and their photos and descriptions are deleted;</li>
            <li>what you saved and your notices are deleted.</li>
          </ul>
          <p class="text-sm text-slate-700">
            The messages you sent stay in the other person's conversation (shown as from a deleted
            member), as do the titles of your ads, reports you filed, and the records of what
            administrators did.
          </p>

          @if (isAdministrator()) {
            <div
              class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
              role="status"
            >
              You are an administrator. Ask another administrator to remove your administrator role
              first (Administration → Accounts), then come back here.
            </div>
          } @else if (!confirming()) {
            <button type="button" class="btn btn-secondary" (click)="startDeleting()">
              Delete my account…
            </button>
          } @else {
            <form
              [formGroup]="form"
              (ngSubmit)="deleteAccount()"
              novalidate
              class="space-y-4 rounded-xl border border-red-200 bg-red-50/40 p-4"
            >
              @if (deleteError(); as message) {
                <div
                  class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
                  role="alert"
                >
                  {{ message }}
                </div>
              }
              <div>
                <label class="field-label" for="delete-password">Your password</label>
                <input
                  id="delete-password"
                  type="password"
                  class="field-input"
                  formControlName="currentPassword"
                  autocomplete="current-password"
                  aria-required="true"
                  aria-describedby="delete-password-error"
                  [attr.aria-invalid]="errorOf('currentPassword') ? 'true' : null"
                />
                <p
                  id="delete-password-error"
                  class="field-error"
                  [hidden]="!errorOf('currentPassword')"
                >
                  {{ errorOf('currentPassword') }}
                </p>
              </div>
              @if (needsCode()) {
                <div>
                  <label class="field-label" for="delete-code"
                    >Code from your authenticator app</label
                  >
                  <input
                    id="delete-code"
                    type="text"
                    class="field-input"
                    formControlName="code"
                    autocomplete="one-time-code"
                    autocapitalize="none"
                    spellcheck="false"
                    aria-required="true"
                    aria-describedby="delete-code-hint delete-code-error"
                    [attr.aria-invalid]="errorOf('code') ? 'true' : null"
                  />
                  <p id="delete-code-hint" class="mt-1.5 text-sm text-slate-600">
                    Six digits, or one of your recovery codes.
                  </p>
                  <p id="delete-code-error" class="field-error" [hidden]="!errorOf('code')">
                    {{ errorOf('code') }}
                  </p>
                </div>
              }
              <div>
                <label
                  class="flex items-start gap-3 text-sm text-slate-800"
                  for="delete-understand"
                >
                  <input
                    id="delete-understand"
                    type="checkbox"
                    class="mt-0.5 size-4 shrink-0 rounded border-slate-400"
                    formControlName="understand"
                    aria-describedby="delete-understand-error"
                    [attr.aria-invalid]="errorOf('understand') ? 'true' : null"
                  />
                  <span>I understand that deleting my account cannot be undone.</span>
                </label>
                <p
                  id="delete-understand-error"
                  class="field-error"
                  [hidden]="!errorOf('understand')"
                >
                  {{ errorOf('understand') }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <button type="submit" class="btn btn-primary" [disabled]="deleting()">
                  {{ deleting() ? 'Deleting…' : 'Delete my account for good' }}
                </button>
                <button
                  type="button"
                  class="btn btn-secondary"
                  [disabled]="deleting()"
                  (click)="cancel()"
                >
                  Cancel
                </button>
              </div>
            </form>
          }
        </div>
      </div>
    </section>
  `,
})
export class YourData {
  private readonly accountApi = inject(AccountApi);
  private readonly twoStepApi = inject(TwoStepApi);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly isAdministrator = this.session.isAdmin;

  protected readonly downloading = signal(false);
  protected readonly downloadError = signal<string | null>(null);

  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  private readonly fieldErrors = signal<Readonly<Record<string, string>>>({});
  /** Whether two-step sign-in is on, which is when the deletion also needs a code. Unknown (false) until the status has arrived. */
  private readonly twoStepOn = signal(false);
  protected readonly needsCode = computed(() => this.twoStepOn());

  protected readonly form = inject(NonNullableFormBuilder).group({
    currentPassword: ['', [Validators.required]],
    code: [''],
    understand: [false, [Validators.requiredTrue]],
  });

  constructor() {
    this.twoStepApi
      .status()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((status) => this.twoStepOn.set(status?.enabled ?? false));
  }

  protected errorOf(field: 'currentPassword' | 'code' | 'understand'): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  /** Asks for the copy and hands it to the browser as a file. */
  protected download(): void {
    if (this.downloading()) {
      return;
    }
    this.downloading.set(true);
    this.downloadError.set(null);
    this.accountApi
      .exportData()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.downloading.set(false);
          this.save(JSON.stringify(data, null, 2));
        },
        error: (error: unknown) => {
          this.downloading.set(false);
          this.downloadError.set(toApiError(error).message);
        },
      });
  }

  protected startDeleting(): void {
    this.confirming.set(true);
    this.deleteError.set(null);
    this.fieldErrors.set({});
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#delete-password')?.focus(),
      {
        injector: this.injector,
      },
    );
  }

  protected cancel(): void {
    this.confirming.set(false);
    this.form.reset();
    this.deleteError.set(null);
    this.fieldErrors.set({});
  }

  protected deleteAccount(): void {
    if (this.deleting()) {
      return;
    }
    const { currentPassword, code, understand } = this.form.getRawValue();
    const missing: Record<string, string> = {};
    if (currentPassword === '') {
      missing['currentPassword'] = 'Enter your password.';
    }
    if (this.needsCode() && code.trim() === '') {
      missing['code'] = 'Enter the code from your authenticator app.';
    }
    if (!understand) {
      missing['understand'] = 'Tick the box to confirm that you understand.';
    }
    this.fieldErrors.set(missing);
    const first = ['currentPassword', 'code', 'understand'].find((field) => field in missing);
    if (first) {
      this.focus(
        first === 'currentPassword'
          ? '#delete-password'
          : first === 'code'
            ? '#delete-code'
            : '#delete-understand',
      );
      return;
    }

    this.deleting.set(true);
    this.deleteError.set(null);
    this.accountApi
      .deleteAccount({ currentPassword, code: this.needsCode() ? code.trim() : null })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          // The server has deleted the sessions; this screen forgets the sign-in too and goes home.
          this.session.logout().subscribe();
          this.toasts.success('Your account was deleted.');
          void this.router.navigateByUrl('/');
        },
        error: (error: unknown) => this.failed(toApiError(error)),
      });
  }

  private failed(error: ApiError): void {
    this.deleting.set(false);
    const found: Record<string, string> = {};
    for (const field of ['currentPassword', 'code']) {
      const message = error.fieldMessage(field);
      if (message) {
        found[field] = message;
      }
    }
    this.fieldErrors.set(found);
    if (Object.keys(found).length > 0) {
      this.deleteError.set(null);
      this.focus('currentPassword' in found ? '#delete-password' : '#delete-code');
      return;
    }
    this.deleteError.set(error.message);
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  /** Hands the text to the browser as a file. The browser's own download is used, so nothing is kept in the page. */
  private save(text: string): void {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'resalemarket-my-data.json';
      link.click();
      URL.revokeObjectURL(url);
      this.toasts.success('Your data was downloaded.');
    } catch {
      this.downloadError.set('Could not save the file. Try again, or use another browser.');
    }
  }
}
