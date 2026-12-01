import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminReport, REPORT_NOTE_MAX, TAKE_DOWN_NOTE_MAX } from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Page } from '../../core/models/page';
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  ReportReason,
  ReportStatus,
  reportReasonLabel,
  reportStatusBadgeClass,
  reportStatusLabel,
} from '../../core/models/report';
import { Toasts } from '../../core/notifications/toasts';
import { AdminApi } from '../../core/services/admin-api';
import { Pager } from '../../shared/components/pager';
import { statusBadgeClass, statusLabel } from '../../shared/listing/listing-labels';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<AdminReport> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;

type Decision = 'review' | 'resolve' | 'dismiss';

/** What is being decided on one report right now, if anything: its panel is open under it. */
interface Acting {
  readonly id: string;
  readonly decision: 'resolve' | 'dismiss';
}

/**
 * The moderation queue: reports of listings, the ones waiting for a decision oldest first. For each, a moderator sees why it was filed, who filed it
 * and the listing it is about (with how many reports wait for that listing), and decides: take it up, resolve it (optionally taking the ad down, in
 * which case the seller reads the note and every other report about the ad is closed with it) or dismiss it. The reporter is told the outcome and
 * the decision is audited, both by the server. A decided report is final.
 */
@Component({
  selector: 'app-admin-reports',
  imports: [RouterLink, Pager, NepalDatePipe],
  template: `
    <h2 class="text-xl font-bold tracking-tight text-slate-900">Reports</h2>

    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label class="field-label" for="reports-status">Status</label>
        <select id="reports-status" class="field-input" (change)="chooseStatus($event)">
          <option value="" [selected]="status() === null">Any</option>
          @for (option of statuses; track option) {
            <option [value]="option" [selected]="status() === option">
              {{ statusText(option) }}
            </option>
          }
        </select>
      </div>
      <div>
        <label class="field-label" for="reports-reason">Reason</label>
        <select id="reports-reason" class="field-input" (change)="chooseReason($event)">
          <option value="" [selected]="reason() === null">Any</option>
          @for (option of reasons; track option.value) {
            <option [value]="option.value" [selected]="reason() === option.value">
              {{ option.label }}
            </option>
          }
        </select>
      </div>
    </div>

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading the reports">
            @for (placeholder of placeholders; track placeholder) {
              <div class="skeleton h-32" aria-hidden="true"></div>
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
          @if (items().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <h3 class="text-lg font-semibold text-slate-900">
                {{ status() === 'OPEN' ? 'No new reports' : 'No reports found' }}
              </h3>
              <p class="mt-1 text-sm text-slate-600">
                {{
                  status() === 'OPEN'
                    ? 'Everything that was reported has been looked at.'
                    : 'Try another status or reason.'
                }}
              </p>
            </div>
          } @else {
            <p class="mb-3 text-sm text-slate-600">
              {{ page().totalElements }} {{ page().totalElements === 1 ? 'report' : 'reports' }}
            </p>
            <ul class="space-y-3">
              @for (report of items(); track report.id) {
                <li class="card p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {{ reasonText(report.reason) }}
                      <span class="badge" [class]="badgeClass(report.status)">{{
                        statusText(report.status)
                      }}</span>
                    </h3>
                    <time class="text-sm text-slate-600" [attr.datetime]="report.createdAt"
                      >Reported {{ report.createdAt | nepalDate: 'datetime' }}</time
                    >
                  </div>
                  <p class="mt-1 text-sm text-slate-700">
                    By
                    @if (report.reporter; as person) {
                      <span class="font-medium">{{ person.displayName }}</span> ({{ person.email }})
                    } @else {
                      an unknown account
                    }
                  </p>
                  @if (report.description) {
                    <blockquote
                      class="mt-2 border-l-4 border-slate-300 pl-3 text-sm break-words text-slate-800"
                    >
                      {{ report.description }}
                    </blockquote>
                  }

                  @if (report.listing; as ad) {
                    <div class="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                      <p class="flex flex-wrap items-center gap-2">
                        <a
                          [routerLink]="['/listings', ad.listing.id]"
                          class="font-semibold break-words text-slate-900 underline underline-offset-2"
                          >{{ ad.listing.title }}</a
                        >
                        <span class="badge" [class]="listingBadge(ad.listing.status)">{{
                          listingStatus(ad.listing.status)
                        }}</span>
                        @if (ad.unhandledReports > 1) {
                          <span class="badge badge-danger"
                            >{{ ad.unhandledReports }} reports waiting on this ad</span
                          >
                        }
                      </p>
                      <p class="mt-1 text-slate-600">
                        @if (ad.seller; as owner) {
                          Sold by {{ owner.displayName }} ({{ owner.email }})
                        } @else {
                          Seller unknown
                        }
                      </p>
                    </div>
                  }

                  @if (report.reviewer || report.resolutionNote) {
                    <p class="mt-3 text-sm text-slate-700">
                      @if (report.reviewer; as reviewer) {
                        {{ report.status === 'UNDER_REVIEW' ? 'Taken up by' : 'Decided by' }}
                        <span class="font-medium">{{ reviewer.displayName }}</span>
                        @if (report.reviewedAt) {
                          on {{ report.reviewedAt | nepalDate: 'datetime' }}
                        }
                      }
                      @if (report.resolutionNote) {
                        — {{ report.resolutionNote }}
                      }
                    </p>
                  }

                  @if (open(report)) {
                    <div class="mt-3 flex flex-wrap gap-2">
                      @if (report.status === 'OPEN') {
                        <button
                          type="button"
                          class="btn btn-secondary"
                          [disabled]="working()"
                          [attr.aria-label]="'Take up this report: ' + reasonText(report.reason)"
                          (click)="takeUp(report)"
                        >
                          Take up
                        </button>
                      }
                      <button
                        type="button"
                        class="btn btn-primary"
                        [attr.aria-label]="'Resolve this report: ' + reasonText(report.reason)"
                        (click)="begin(report, 'resolve')"
                      >
                        Resolve…
                      </button>
                      <button
                        type="button"
                        class="btn btn-secondary"
                        [attr.aria-label]="'Dismiss this report: ' + reasonText(report.reason)"
                        (click)="begin(report, 'dismiss')"
                      >
                        Dismiss…
                      </button>
                    </div>
                  }

                  @if (acting(); as panel) {
                    @if (panel.id === report.id) {
                      <form
                        class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                        (submit)="decide($event, report)"
                      >
                        <h4 class="text-sm font-semibold text-slate-900">
                          {{
                            panel.decision === 'resolve'
                              ? 'Resolve this report'
                              : 'Dismiss this report'
                          }}
                        </h4>
                        <p class="mt-1 text-sm text-slate-600">
                          {{
                            panel.decision === 'resolve'
                              ? 'The person who reported it is thanked.'
                              : 'The person who reported it is told that nothing broke the rules. They do not see your note.'
                          }}
                        </p>
                        @if (panel.decision === 'resolve' && takeable(report)) {
                          <label class="mt-3 flex items-start gap-2 text-sm text-slate-800">
                            <input
                              type="checkbox"
                              class="mt-0.5 size-4 accent-brand-600"
                              id="take-down"
                              [checked]="removeListing()"
                              (change)="toggleRemove($event)"
                            />
                            <span>
                              Also take the ad down. The seller is told, and every other report
                              about this ad is closed with this one.
                            </span>
                          </label>
                        }
                        <label class="field-label mt-3" for="report-note">
                          {{
                            removeListing() && panel.decision === 'resolve'
                              ? 'Why is the ad taken down? The seller reads this.'
                              : 'Note (optional)'
                          }}
                        </label>
                        <textarea
                          id="report-note"
                          class="field-input"
                          rows="3"
                          [attr.maxlength]="noteLimit()"
                          [attr.aria-invalid]="noteError() ? 'true' : null"
                          aria-describedby="report-note-error"
                          [value]="note()"
                          (input)="typeNote($event)"
                        ></textarea>
                        <p id="report-note-error" class="field-error" [hidden]="!noteError()">
                          {{ noteError() }}
                        </p>
                        <div class="mt-3 flex flex-wrap gap-2">
                          <button type="submit" class="btn btn-primary" [disabled]="working()">
                            {{
                              working()
                                ? 'Saving…'
                                : panel.decision === 'resolve'
                                  ? 'Resolve report'
                                  : 'Dismiss report'
                            }}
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
export class AdminReports {
  private readonly api = inject(AdminApi);
  private readonly session = inject(AuthSession);
  private readonly toasts = inject(Toasts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly statuses = REPORT_STATUSES;
  protected readonly reasons = REPORT_REASONS;
  protected readonly placeholders = [1, 2, 3];

  /** The queue starts with what is new: that is the work to do. */
  protected readonly status = signal<ReportStatus | null>('OPEN');
  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly pageIndex = signal(0);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  protected readonly acting = signal<Acting | null>(null);
  protected readonly note = signal('');
  protected readonly removeListing = signal(false);
  protected readonly noteError = signal<string | null>(null);
  protected readonly working = signal(false);

  private readonly me = computed(() => this.session.user()?.id ?? null);

  constructor() {
    toObservable(
      computed(() => ({
        status: this.status(),
        reason: this.reason(),
        page: this.pageIndex(),
        attempt: this.attempt(),
      })),
    )
      .pipe(
        switchMap(({ status, reason, page }) =>
          this.api.reports({ status, reason }, page, PAGE_SIZE).pipe(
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
  protected readonly items = computed(() => this.page().content);
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });
  /** The longest note for what is being decided: shorter when it is what the seller reads. */
  protected readonly noteLimit = computed(() =>
    this.removeListing() ? TAKE_DOWN_NOTE_MAX : REPORT_NOTE_MAX,
  );

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected chooseStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.status.set(value === '' ? null : (value as ReportStatus));
    this.pageIndex.set(0);
    this.close();
  }

  protected chooseReason(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.reason.set(value === '' ? null : (value as ReportReason));
    this.pageIndex.set(0);
    this.close();
  }

  protected reasonText(reason: ReportReason): string {
    return reportReasonLabel(reason);
  }

  protected statusText(status: ReportStatus): string {
    return reportStatusLabel(status);
  }

  protected badgeClass(status: ReportStatus): string {
    return reportStatusBadgeClass(status);
  }

  protected listingStatus(status: Parameters<typeof statusLabel>[0]): string {
    return statusLabel(status);
  }

  protected listingBadge(status: Parameters<typeof statusBadgeClass>[0]): string {
    return statusBadgeClass(status);
  }

  /** A report that still waits for a decision. */
  protected open(report: AdminReport): boolean {
    return report.status === 'OPEN' || report.status === 'UNDER_REVIEW';
  }

  /** Whether the ad can be taken down: it is live or waits for review, and it is not the signed-in administrator's own. */
  protected takeable(report: AdminReport): boolean {
    const ad = report.listing;
    if (ad === null || ad.seller?.id === this.me()) {
      return false;
    }
    return ['ACTIVE', 'RESERVED', 'PENDING_REVIEW'].includes(ad.listing.status);
  }

  protected typeNote(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
    this.noteError.set(null);
  }

  protected toggleRemove(event: Event): void {
    this.removeListing.set((event.target as HTMLInputElement).checked);
    this.noteError.set(null);
  }

  protected begin(report: AdminReport, decision: 'resolve' | 'dismiss'): void {
    this.acting.set({ id: report.id, decision });
    this.note.set('');
    this.removeListing.set(false);
    this.noteError.set(null);
    queueMicrotask(() =>
      this.host.nativeElement.querySelector<HTMLElement>('#report-note')?.focus(),
    );
  }

  protected close(): void {
    this.acting.set(null);
    this.noteError.set(null);
  }

  protected takeUp(report: AdminReport): void {
    this.send(report, { status: 'UNDER_REVIEW', note: null, removeListing: false }, 'review');
  }

  protected decide(event: Event, report: AdminReport): void {
    event.preventDefault();
    const panel = this.acting();
    if (this.working() || panel === null) {
      return;
    }
    const note = this.note().trim();
    const removing = panel.decision === 'resolve' && this.removeListing();
    if (removing && note === '') {
      this.noteError.set('Say why the ad is taken down: the seller reads it.');
      return;
    }
    if (note.length > (removing ? TAKE_DOWN_NOTE_MAX : REPORT_NOTE_MAX)) {
      this.noteError.set(
        `Use at most ${removing ? TAKE_DOWN_NOTE_MAX : REPORT_NOTE_MAX} characters.`,
      );
      return;
    }
    this.noteError.set(null);
    this.send(
      report,
      {
        status: panel.decision === 'resolve' ? 'RESOLVED' : 'DISMISSED',
        note: note === '' ? null : note,
        removeListing: removing,
      },
      panel.decision,
    );
  }

  private send(
    report: AdminReport,
    decision: Parameters<AdminApi['decideReport']>[1],
    kind: Decision,
  ): void {
    if (this.working()) {
      return;
    }
    this.working.set(true);
    this.api.decideReport(report.id, decision).subscribe({
      next: (updated) => {
        this.working.set(false);
        this.close();
        this.toasts.success(
          kind === 'review'
            ? 'You took the report up.'
            : kind === 'resolve'
              ? 'The report was resolved.'
              : 'The report was dismissed.',
        );
        this.replace(updated);
        // Taking an ad down closes the other reports about it too, so the queue is read again, quietly, to show it as it is now.
        this.refreshQuietly();
      },
      error: (error: unknown) => {
        this.working.set(false);
        const failure = toApiError(error);
        const noteMessage = failure.fieldMessage('note');
        if (noteMessage) {
          this.noteError.set(noteMessage);
          return;
        }
        this.toasts.error(failure.message);
        if (failure.status === 404 || failure.status === 422) {
          this.close();
          this.attempt.update((count) => count + 1); // somebody else decided first: show the queue as it is now
        }
      },
    });
  }

  private replace(updated: AdminReport): void {
    const state = this.state();
    if (state.kind === 'ready') {
      this.state.set({
        kind: 'ready',
        page: {
          ...state.page,
          content: state.page.content.map((report) =>
            report.id === updated.id ? updated : report,
          ),
        },
      });
    }
  }

  /** Asks for the page again without the placeholders; an answer for a page or filter the person has since left is dropped, and a failure changes nothing. */
  private refreshQuietly(): void {
    const { status, reason, page } = {
      status: this.status(),
      reason: this.reason(),
      page: this.pageIndex(),
    };
    this.api.reports({ status, reason }, page, PAGE_SIZE).subscribe({
      next: (result) => {
        if (
          status === this.status() &&
          reason === this.reason() &&
          page === this.pageIndex() &&
          this.state().kind === 'ready'
        ) {
          this.state.set({ kind: 'ready', page: result });
        }
      },
      error: () => undefined,
    });
  }
}
