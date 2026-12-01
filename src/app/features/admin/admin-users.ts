import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import {
  ACCOUNT_STATUS_OPTIONS,
  ADMIN_ROLE_OPTIONS,
  AccountStatus,
  AdminRoleFilter,
  AdminUser,
  accountStatusBadgeClass,
  accountStatusLabel,
  isAdministrator,
} from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Page } from '../../core/models/page';
import { Toasts } from '../../core/notifications/toasts';
import { AdminApi } from '../../core/services/admin-api';
import { RouterLink } from '@angular/router';
import { Pager } from '../../shared/components/pager';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<AdminUser> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;
/** The longest reason the server accepts for a suspension. */
export const SUSPENSION_REASON_MAX = 500;

/** What is being asked of one account right now, if anything: its panel is open under its row. */
interface Acting {
  readonly id: string;
  readonly kind: 'suspend' | 'reactivate' | 'grantAdmin' | 'revokeAdmin' | 'resetTwoStep';
}

/**
 * User management: find accounts by name, address or id, narrow them by standing and role, suspend or reactivate them, and give or take the
 * administrator role. A suspension needs a reason (it goes on the audit trail) and ends the person's sessions at once; an administrator's account,
 * including the signed-in one, cannot be suspended, so it has no such button (the server refuses it as well). Nobody can remove their own
 * administrator role, which is how the last administrator is kept.
 */
@Component({
  selector: 'app-admin-users',
  imports: [Pager, NepalDatePipe, RouterLink],
  template: `
    <h2 class="text-xl font-bold tracking-tight text-slate-900">Accounts</h2>

    <form
      class="mt-4 grid gap-4 sm:grid-cols-[1fr_auto_auto]"
      role="search"
      (submit)="search($event)"
    >
      <div>
        <label class="field-label" for="users-query">Name, e-mail address or account id</label>
        <input
          id="users-query"
          type="search"
          class="field-input"
          name="query"
          autocomplete="off"
          [value]="draft()"
          (input)="typeQuery($event)"
        />
      </div>
      <div>
        <label class="field-label" for="users-status">Standing</label>
        <select
          id="users-status"
          class="field-input"
          [value]="status() ?? ''"
          (change)="chooseStatus($event)"
        >
          <option value="">Any</option>
          @for (option of statuses; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
      <div>
        <label class="field-label" for="users-role">Role</label>
        <select
          id="users-role"
          class="field-input"
          [value]="role() ?? ''"
          (change)="chooseRole($event)"
        >
          <option value="">Anyone</option>
          @for (option of roles; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
      <div class="sm:col-span-3">
        <button type="submit" class="btn btn-primary">Search</button>
      </div>
    </form>

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading the accounts">
            @for (placeholder of placeholders; track placeholder) {
              <div class="skeleton h-24" aria-hidden="true"></div>
            }
          </div>
        }
        @case ('error') {
          <div class="card p-6" role="alert">
            <p class="text-sm text-slate-700">{{ errorMessage() }}</p>
            <button type="button" class="btn btn-primary mt-4" (click)="retry()">Try again</button>
          </div>
        }
        @case ('ready') {
          @if (users().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <h3 class="text-lg font-semibold text-slate-900">No accounts found</h3>
              <p class="mt-1 text-sm text-slate-600">
                Try another name or address, or clear the filters.
              </p>
            </div>
          } @else {
            <p class="mb-3 text-sm text-slate-600">
              {{ page().totalElements }} {{ page().totalElements === 1 ? 'account' : 'accounts' }}
            </p>
            <ul class="space-y-3">
              @for (user of users(); track user.id) {
                <li class="card p-4">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="min-w-0">
                      <h3 class="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                        <span class="break-words">{{ user.displayName }}</span>
                        <span class="badge" [class]="badgeClass(user.status)">{{
                          statusText(user.status)
                        }}</span>
                        @if (administrator(user)) {
                          <span class="badge badge-brand">Administrator</span>
                        }
                        @if (user.twoStepEnabled) {
                          <span class="badge badge-neutral">Two-step</span>
                        }
                        @if (user.id === me()) {
                          <span class="badge badge-neutral">You</span>
                        }
                      </h3>
                      <p class="mt-0.5 text-sm break-all text-slate-700">{{ user.email }}</p>
                      <p class="mt-1 text-sm text-slate-600">
                        Joined {{ user.createdAt | nepalDate }}
                        @if (user.lastLoginAt) {
                          · Last sign-in {{ user.lastLoginAt | nepalDate: 'datetime' }}
                        } @else {
                          · Has not signed in
                        }
                        · {{ user.liveListings }} live of {{ user.totalListings }}
                        {{ user.totalListings === 1 ? 'ad' : 'ads' }}
                      </p>
                      @if (user.status === 'SUSPENDED') {
                        <p class="mt-1 text-sm text-red-800">
                          Suspended {{ user.suspendedAt | nepalDate }}: {{ user.suspensionReason }}
                        </p>
                      }
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <a
                        [routerLink]="['/admin/listings']"
                        [queryParams]="{ seller: user.id }"
                        class="btn btn-ghost"
                        [attr.aria-label]="'Ads of ' + user.displayName"
                        >Ads</a
                      >
                      @if (canSuspend(user)) {
                        <button
                          type="button"
                          class="btn btn-secondary"
                          [attr.aria-label]="'Suspend ' + user.displayName"
                          (click)="open(user, 'suspend')"
                        >
                          Suspend
                        </button>
                      }
                      @if (user.status === 'SUSPENDED') {
                        <button
                          type="button"
                          class="btn btn-secondary"
                          [attr.aria-label]="'Reactivate ' + user.displayName"
                          (click)="open(user, 'reactivate')"
                        >
                          Reactivate
                        </button>
                      }
                      @if (canGrantAdmin(user)) {
                        <button
                          type="button"
                          class="btn btn-ghost"
                          [attr.aria-label]="'Make ' + user.displayName + ' an administrator'"
                          (click)="open(user, 'grantAdmin')"
                        >
                          Make administrator
                        </button>
                      }
                      @if (user.twoStepEnabled && user.id !== me()) {
                        <button
                          type="button"
                          class="btn btn-ghost"
                          [attr.aria-label]="'Reset the two-step sign-in of ' + user.displayName"
                          (click)="open(user, 'resetTwoStep')"
                        >
                          Reset two-step
                        </button>
                      }
                      @if (canRevokeAdmin(user)) {
                        <button
                          type="button"
                          class="btn btn-ghost"
                          [attr.aria-label]="'Remove the administrator role of ' + user.displayName"
                          (click)="open(user, 'revokeAdmin')"
                        >
                          Remove administrator
                        </button>
                      }
                    </div>
                  </div>

                  @if (acting(); as panel) {
                    @if (panel.id === user.id) {
                      @if (panel.kind === 'suspend') {
                        <form
                          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                          (submit)="suspend($event, user)"
                        >
                          <label class="field-label" [for]="'reason-' + user.id">
                            Why is {{ user.displayName }} being suspended?
                          </label>
                          <textarea
                            [id]="'reason-' + user.id"
                            class="field-input"
                            rows="3"
                            name="reason"
                            [attr.maxlength]="reasonMax"
                            [attr.aria-invalid]="reasonError() ? 'true' : null"
                            [attr.aria-describedby]="'reason-hint-' + user.id"
                            [value]="reason()"
                            (input)="typeReason($event)"
                          ></textarea>
                          <p [id]="'reason-hint-' + user.id" class="mt-1.5 text-sm text-slate-600">
                            They are signed out at once and their ads leave the public pages. The
                            reason is kept on the audit trail.
                          </p>
                          @if (reasonError(); as message) {
                            <p class="field-error" role="alert">{{ message }}</p>
                          }
                          <div class="mt-3 flex flex-wrap gap-2">
                            <button type="submit" class="btn btn-primary" [disabled]="working()">
                              {{ working() ? 'Suspending…' : 'Suspend account' }}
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
                      } @else if (
                        panel.kind === 'grantAdmin' ||
                        panel.kind === 'revokeAdmin' ||
                        panel.kind === 'resetTwoStep'
                      ) {
                        <div
                          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                          role="alertdialog"
                          [attr.aria-labelledby]="'confirm-' + user.id"
                        >
                          <p [id]="'confirm-' + user.id" class="text-sm font-medium text-slate-900">
                            @if (panel.kind === 'grantAdmin') {
                              Make {{ user.displayName }} an administrator? They will be able to
                              approve and take down ads, decide reports, suspend accounts and give
                              the role to others. It is recorded on the audit trail.
                            } @else if (panel.kind === 'resetTwoStep') {
                              Remove the two-step sign-in of {{ user.displayName }}? Do this only
                              for a person who has lost both their phone and their recovery codes
                              and whom you have been able to recognise: afterwards their password
                              alone signs in. It is recorded on the audit trail.
                            } @else {
                              Remove the administrator role of {{ user.displayName }}? Their access
                              to the administration area ends on their very next request; their
                              account and ads stay as they are.
                            }
                          </p>
                          <div class="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              class="btn btn-primary"
                              [disabled]="working()"
                              (click)="changeRole(user, panel.kind)"
                            >
                              @if (panel.kind === 'grantAdmin') {
                                {{ working() ? 'Saving…' : 'Yes, make administrator' }}
                              } @else if (panel.kind === 'resetTwoStep') {
                                {{ working() ? 'Saving…' : 'Yes, reset two-step' }}
                              } @else {
                                {{ working() ? 'Saving…' : 'Yes, remove the role' }}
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
                        </div>
                      } @else {
                        <div
                          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                          role="alertdialog"
                          [attr.aria-labelledby]="'confirm-' + user.id"
                        >
                          <p [id]="'confirm-' + user.id" class="text-sm font-medium text-slate-900">
                            Let {{ user.displayName }} sign in again? Their ads that were live
                            return to the public pages.
                          </p>
                          <div class="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              class="btn btn-primary"
                              [disabled]="working()"
                              (click)="reactivate(user)"
                            >
                              {{ working() ? 'Reactivating…' : 'Yes, reactivate' }}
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
                        </div>
                      }
                    }
                  }
                </li>
              }
            </ul>
            <app-pager
              class="mt-6"
              [page]="page().page"
              [totalPages]="page().totalPages"
              (pageChange)="pageIndex.set($event)"
            />
          }
        }
      }
    </div>
  `,
})
export class AdminUsers {
  private readonly api = inject(AdminApi);
  private readonly session = inject(AuthSession);
  private readonly toasts = inject(Toasts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly statuses = ACCOUNT_STATUS_OPTIONS;
  protected readonly roles = ADMIN_ROLE_OPTIONS;
  protected readonly placeholders = [1, 2, 3];
  protected readonly reasonMax = SUSPENSION_REASON_MAX;

  /** What is typed in the search box; it becomes the search when the form is submitted. */
  protected readonly draft = signal('');
  private readonly applied = signal('');
  protected readonly status = signal<AccountStatus | null>(null);
  protected readonly role = signal<AdminRoleFilter | null>(null);
  protected readonly pageIndex = signal(0);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  /** The person whose panel is open, and what the administrator is typing for it. */
  protected readonly acting = signal<Acting | null>(null);
  protected readonly reason = signal('');
  protected readonly reasonError = signal<string | null>(null);
  protected readonly working = signal(false);

  protected readonly me = computed(() => this.session.user()?.id ?? null);

  constructor() {
    toObservable(
      computed(() => ({
        query: this.applied(),
        status: this.status(),
        role: this.role(),
        page: this.pageIndex(),
        attempt: this.attempt(),
      })),
    )
      .pipe(
        switchMap(({ query, status, role, page }) =>
          this.api.users({ query, status, role }, page, PAGE_SIZE).pipe(
            map((result): State => ({ kind: 'ready', page: result })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected readonly page = computed(() => {
    const state = this.state();
    return state.kind === 'ready'
      ? state.page
      : {
          content: [],
          page: 0,
          size: PAGE_SIZE,
          totalElements: 0,
          totalPages: 0,
          first: true,
          last: true,
        };
  });
  protected readonly users = computed(() => this.page().content);
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected typeQuery(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }

  protected typeReason(event: Event): void {
    this.reason.set((event.target as HTMLTextAreaElement).value);
  }

  protected search(event: Event): void {
    event.preventDefault();
    this.close();
    this.applied.set(this.draft().trim());
    this.pageIndex.set(0);
  }

  protected chooseStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.status.set(value === '' ? null : (value as AccountStatus));
    this.pageIndex.set(0);
    this.close();
  }

  protected chooseRole(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.role.set(value === '' ? null : (value as AdminRoleFilter));
    this.pageIndex.set(0);
    this.close();
  }

  protected statusText(status: AccountStatus): string {
    return accountStatusLabel(status);
  }

  protected badgeClass(status: AccountStatus): string {
    return accountStatusBadgeClass(status);
  }

  protected administrator(user: AdminUser): boolean {
    return isAdministrator(user);
  }

  /** Only an active member can be suspended: not an administrator (the server refuses it), not oneself, not an account that is gone. */
  protected canSuspend(user: AdminUser): boolean {
    return user.status === 'ACTIVE' && !isAdministrator(user) && user.id !== this.me();
  }

  /** Only an active member who is not an administrator yet can be made one. */
  protected canGrantAdmin(user: AdminUser): boolean {
    return user.status === 'ACTIVE' && !isAdministrator(user);
  }

  /** Another administrator's role can be removed; one's own cannot (the server refuses it too), so the last administrator stays. */
  protected canRevokeAdmin(user: AdminUser): boolean {
    return isAdministrator(user) && user.id !== this.me();
  }

  protected open(user: AdminUser, kind: Acting['kind']): void {
    this.acting.set({ id: user.id, kind });
    this.reason.set('');
    this.reasonError.set(null);
    if (kind === 'suspend') {
      // The panel is drawn on the next change detection; focus goes to its field once it exists.
      queueMicrotask(() =>
        this.host.nativeElement.querySelector<HTMLElement>(`#reason-${user.id}`)?.focus(),
      );
    }
  }

  protected close(): void {
    this.acting.set(null);
    this.reasonError.set(null);
  }

  protected suspend(event: Event, user: AdminUser): void {
    event.preventDefault();
    if (this.working()) {
      return;
    }
    const reason = this.reason().trim();
    if (reason === '') {
      this.reasonError.set('Say why the account is suspended.');
      return;
    }
    if (reason.length > SUSPENSION_REASON_MAX) {
      this.reasonError.set(`Use at most ${SUSPENSION_REASON_MAX} characters.`);
      return;
    }
    this.reasonError.set(null);
    this.working.set(true);
    this.api.suspendUser(user.id, reason).subscribe({
      next: (updated) => this.done(updated, `${updated.displayName} was suspended.`),
      error: (error: unknown) => this.failed(error, true),
    });
  }

  protected changeRole(user: AdminUser, kind: 'grantAdmin' | 'revokeAdmin' | 'resetTwoStep'): void {
    if (this.working()) {
      return;
    }
    this.working.set(true);
    if (kind === 'resetTwoStep') {
      this.api.resetTwoStep(user.id).subscribe({
        next: (updated) =>
          this.done(updated, `The two-step sign-in of ${updated.displayName} was removed.`),
        error: (error: unknown) => this.failed(error, false),
      });
    } else if (kind === 'grantAdmin') {
      this.api.grantAdmin(user.id).subscribe({
        next: (updated) => this.done(updated, `${updated.displayName} is now an administrator.`),
        error: (error: unknown) => this.failed(error, false),
      });
    } else {
      this.api.revokeAdmin(user.id).subscribe({
        next: (updated) =>
          this.done(updated, `${updated.displayName} is no longer an administrator.`),
        error: (error: unknown) => this.failed(error, false),
      });
    }
  }

  protected reactivate(user: AdminUser): void {
    if (this.working()) {
      return;
    }
    this.working.set(true);
    this.api.reactivateUser(user.id).subscribe({
      next: (updated) => this.done(updated, `${updated.displayName} can sign in again.`),
      error: (error: unknown) => this.failed(error, false),
    });
  }

  private done(updated: AdminUser, message: string): void {
    this.working.set(false);
    this.close();
    this.toasts.success(message);
    const state = this.state();
    if (state.kind === 'ready') {
      this.state.set({
        kind: 'ready',
        page: {
          ...state.page,
          content: state.page.content.map((user) => (user.id === updated.id ? updated : user)),
        },
      });
    }
  }

  /** A reason the server refused stays next to its field; anything else (somebody else got there first, a rate limit, no network) is a message. */
  private failed(error: unknown, fromForm: boolean): void {
    this.working.set(false);
    const failure = toApiError(error);
    const fieldMessage = failure.fieldMessage('reason');
    if (fromForm && fieldMessage) {
      this.reasonError.set(fieldMessage);
      return;
    }
    this.toasts.error(failure.message);
    if (failure.status === 409 || failure.status === 422 || failure.status === 404) {
      this.close();
      this.attempt.update((count) => count + 1); // the account is not as the list showed it: show it as it is now
    }
  }
}
