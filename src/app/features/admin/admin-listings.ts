import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminListing } from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { ListingStatus } from '../../core/models/listing';
import { Page } from '../../core/models/page';
import { Toasts } from '../../core/notifications/toasts';
import { AdminApi } from '../../core/services/admin-api';
import { ListingApi } from '../../core/services/listing-api';
import { Pager } from '../../shared/components/pager';
import { placeLabel, statusBadgeClass, statusLabel } from '../../shared/listing/listing-labels';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';
import { NprPipe } from '../../shared/pipes/npr-pipe';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<AdminListing> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;
/** The longest reason the server accepts for a rejection. */
export const REJECTION_REASON_MAX = 500;

/** The statuses worth filtering by, in the order a moderator works through them. */
const STATUS_FILTERS: readonly ListingStatus[] = [
  'PENDING_REVIEW',
  'ACTIVE',
  'RESERVED',
  'REJECTED',
  'SOLD',
  'DRAFT',
  'ARCHIVED',
];

type Move = 'approve' | 'reject' | 'takeDown';

/** What is being asked of one listing right now, if anything: its panel is open under its row. */
interface Acting {
  readonly id: string;
  readonly move: Move;
}

/**
 * Listing moderation: every listing in every status, with who sells it and how many reports wait for it. A moderator approves one that waits for
 * review, rejects one with a reason the seller will read, or takes one down; each of those tells the seller and is written to the audit trail by
 * the server. The review queue (the "Under review" filter) is worked oldest first. A listing of the signed-in administrator is theirs to manage
 * as a seller, so it has no moderation buttons here.
 */
@Component({
  selector: 'app-admin-listings',
  imports: [RouterLink, Pager, NprPipe, NepalDatePipe],
  template: `
    <h2 class="text-xl font-bold tracking-tight text-slate-900">Listings</h2>

    <form class="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]" role="search" (submit)="search($event)">
      <div>
        <label class="field-label" for="listings-query">Title or listing id</label>
        <input
          id="listings-query"
          type="search"
          class="field-input"
          name="query"
          autocomplete="off"
          [value]="draft()"
          (input)="typeQuery($event)"
        />
      </div>
      <div>
        <label class="field-label" for="listings-status">Status</label>
        <select
          id="listings-status"
          class="field-input"
          [value]="status() ?? ''"
          (change)="chooseStatus($event)"
        >
          <option value="">Any</option>
          @for (option of statuses; track option) {
            <option [value]="option">{{ statusText(option) }}</option>
          }
        </select>
      </div>
      <div class="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button type="submit" class="btn btn-primary">Search</button>
        @if (seller()) {
          <span class="text-sm text-slate-700">
            Only the ads of one member.
            <a
              routerLink="/admin/listings"
              class="font-medium text-brand-700 underline underline-offset-2"
              >Show everybody's</a
            >
          </span>
        }
      </div>
    </form>

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading the listings">
            @for (placeholder of placeholders; track placeholder) {
              <div class="skeleton h-28" aria-hidden="true"></div>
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
              <h3 class="text-lg font-semibold text-slate-900">No listings found</h3>
              <p class="mt-1 text-sm text-slate-600">
                {{
                  status() === 'PENDING_REVIEW'
                    ? 'Nothing is waiting for review.'
                    : 'Try another title, or clear the filters.'
                }}
              </p>
            </div>
          } @else {
            <p class="mb-3 text-sm text-slate-600">
              {{ page().totalElements }} {{ page().totalElements === 1 ? 'listing' : 'listings' }}
            </p>
            <ul class="space-y-3">
              @for (item of items(); track item.listing.id) {
                <li class="card p-4">
                  <div class="flex items-start gap-3">
                    <span
                      class="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-600"
                      aria-hidden="true"
                    >
                      @if (item.listing.primaryImage; as photo) {
                        <img
                          [src]="photo.url"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          class="absolute inset-0 size-full object-cover"
                        />
                      } @else {
                        <svg
                          class="size-8"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                        >
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <circle cx="9" cy="10" r="1.5" />
                          <path d="m21 16-5-5-8 8" />
                        </svg>
                      }
                    </span>
                    <div class="min-w-0 flex-1">
                      <h3 class="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                        <a
                          [routerLink]="['/listings', item.listing.id]"
                          class="break-words underline-offset-2 hover:underline"
                          >{{ item.listing.title }}</a
                        >
                        <span class="badge" [class]="badgeClass(item.listing.status)">{{
                          statusText(item.listing.status)
                        }}</span>
                        @if (item.unhandledReports > 0) {
                          <span class="badge badge-danger"
                            >{{ item.unhandledReports }}
                            {{ item.unhandledReports === 1 ? 'report' : 'reports' }} waiting</span
                          >
                        }
                      </h3>
                      <p class="mt-0.5 text-sm text-slate-700">
                        {{ item.listing.price | npr }} · {{ item.listing.category.name }} ·
                        {{ place(item) }}
                      </p>
                      <p class="mt-0.5 text-sm text-slate-600">
                        @if (item.seller; as owner) {
                          Sold by <span class="font-medium">{{ owner.displayName }}</span> ({{
                            owner.email
                          }})
                          @if (owner.status !== 'ACTIVE') {
                            <span class="badge badge-danger ml-1">{{
                              owner.status === 'SUSPENDED' ? 'Suspended' : 'Deleted'
                            }}</span>
                          }
                        } @else {
                          Seller unknown
                        }
                        · Posted {{ item.listing.createdAt | nepalDate }}
                      </p>
                      @if (item.rejectionReason) {
                        <p class="mt-1 text-sm text-red-800">
                          Rejected: {{ item.rejectionReason }}
                        </p>
                      }
                    </div>
                  </div>

                  @if (moves(item).length > 0) {
                    <div class="mt-3 flex flex-wrap gap-2">
                      @for (move of moves(item); track move) {
                        <button
                          type="button"
                          class="btn"
                          [class.btn-primary]="move === 'approve'"
                          [class.btn-secondary]="move !== 'approve'"
                          [attr.aria-label]="moveLabel(move) + ': ' + item.listing.title"
                          (click)="open(item, move)"
                        >
                          {{ moveLabel(move) }}
                        </button>
                      }
                    </div>
                  }

                  @if (acting(); as panel) {
                    @if (panel.id === item.listing.id) {
                      @if (panel.move === 'reject') {
                        <form
                          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                          (submit)="reject($event, item)"
                        >
                          <label class="field-label" [for]="'reason-' + item.listing.id"
                            >Why is this ad rejected?</label
                          >
                          <textarea
                            [id]="'reason-' + item.listing.id"
                            class="field-input"
                            rows="3"
                            name="reason"
                            [attr.maxlength]="reasonMax"
                            [attr.aria-invalid]="reasonError() ? 'true' : null"
                            [attr.aria-describedby]="'reason-hint-' + item.listing.id"
                            [value]="reason()"
                            (input)="typeReason($event)"
                          ></textarea>
                          <p
                            [id]="'reason-hint-' + item.listing.id"
                            class="mt-1.5 text-sm text-slate-600"
                          >
                            The seller reads this, and can fix the ad and send it again.
                          </p>
                          @if (reasonError(); as message) {
                            <p class="field-error" role="alert">{{ message }}</p>
                          }
                          <div class="mt-3 flex flex-wrap gap-2">
                            <button type="submit" class="btn btn-primary" [disabled]="working()">
                              {{ working() ? 'Rejecting…' : 'Reject ad' }}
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
                      } @else {
                        <div
                          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
                          role="alertdialog"
                          [attr.aria-labelledby]="'confirm-' + item.listing.id"
                        >
                          <p
                            [id]="'confirm-' + item.listing.id"
                            class="text-sm font-medium text-slate-900"
                          >
                            @if (panel.move === 'approve') {
                              Approve this ad? It goes live and the seller is told.
                            } @else {
                              Take this ad down? It leaves the public pages and the seller is told.
                            }
                          </p>
                          <div class="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              class="btn btn-primary"
                              [disabled]="working()"
                              (click)="confirm(item, panel.move)"
                            >
                              {{
                                working()
                                  ? 'Please wait…'
                                  : 'Yes, ' + moveLabel(panel.move).toLowerCase()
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
export class AdminListings {
  private readonly api = inject(AdminApi);
  private readonly listingApi = inject(ListingApi);
  private readonly session = inject(AuthSession);
  private readonly toasts = inject(Toasts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Bound from the `?seller=` query parameter (the accounts page links here): only one member's ads. */
  readonly seller = input<string | undefined>();

  protected readonly statuses = STATUS_FILTERS;
  protected readonly placeholders = [1, 2, 3];
  protected readonly reasonMax = REJECTION_REASON_MAX;

  protected readonly draft = signal('');
  private readonly applied = signal('');
  protected readonly status = signal<ListingStatus | null>(null);
  protected readonly pageIndex = signal(0);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  protected readonly acting = signal<Acting | null>(null);
  protected readonly reason = signal('');
  protected readonly reasonError = signal<string | null>(null);
  protected readonly working = signal(false);

  private readonly me = computed(() => this.session.user()?.id ?? null);

  constructor() {
    toObservable(
      computed(() => ({
        query: this.applied(),
        status: this.status(),
        sellerId: this.seller() ?? null,
        page: this.pageIndex(),
        attempt: this.attempt(),
      })),
    )
      .pipe(
        switchMap(({ query, status, sellerId, page }) =>
          this.api.listings({ query, status, sellerId }, page, PAGE_SIZE).pipe(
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
    this.status.set(value === '' ? null : (value as ListingStatus));
    this.pageIndex.set(0);
    this.close();
  }

  protected statusText(status: ListingStatus): string {
    return statusLabel(status);
  }

  protected badgeClass(status: ListingStatus): string {
    return statusBadgeClass(status);
  }

  protected place(item: AdminListing): string {
    return placeLabel(item.listing.location, item.listing.locality);
  }

  protected moveLabel(move: Move): string {
    return move === 'approve' ? 'Approve' : move === 'reject' ? 'Reject' : 'Take down';
  }

  /**
   * The moves a moderator has on a listing, which are those the server allows an administrator on somebody else's listing: approve what waits for
   * review, reject what waits or is live, take down what waits or is live. A listing of the signed-in administrator is theirs as a seller.
   */
  protected moves(item: AdminListing): readonly Move[] {
    if (item.seller?.id === this.me()) {
      return [];
    }
    switch (item.listing.status) {
      case 'PENDING_REVIEW':
        return ['approve', 'reject', 'takeDown'];
      case 'ACTIVE':
      case 'RESERVED':
        return ['reject', 'takeDown'];
      default:
        return [];
    }
  }

  protected open(item: AdminListing, move: Move): void {
    this.acting.set({ id: item.listing.id, move });
    this.reason.set('');
    this.reasonError.set(null);
    if (move === 'reject') {
      queueMicrotask(() =>
        this.host.nativeElement.querySelector<HTMLElement>(`#reason-${item.listing.id}`)?.focus(),
      );
    }
  }

  protected close(): void {
    this.acting.set(null);
    this.reasonError.set(null);
  }

  protected confirm(item: AdminListing, move: Move): void {
    this.send(
      item,
      move === 'approve' ? 'ACTIVE' : 'ARCHIVED',
      null,
      move === 'approve' ? 'The ad is live.' : 'The ad was taken down.',
    );
  }

  protected reject(event: Event, item: AdminListing): void {
    event.preventDefault();
    if (this.working()) {
      return;
    }
    const reason = this.reason().trim();
    if (reason === '') {
      this.reasonError.set('Say why the ad is rejected: the seller reads it.');
      return;
    }
    if (reason.length > REJECTION_REASON_MAX) {
      this.reasonError.set(`Use at most ${REJECTION_REASON_MAX} characters.`);
      return;
    }
    this.reasonError.set(null);
    this.send(item, 'REJECTED', reason, 'The ad was rejected.');
  }

  private send(
    item: AdminListing,
    status: ListingStatus,
    reason: string | null,
    success: string,
  ): void {
    if (this.working()) {
      return;
    }
    this.working.set(true);
    this.listingApi.changeStatus(item.listing.id, { status, reason }).subscribe({
      next: (updated) => {
        this.working.set(false);
        this.close();
        this.toasts.success(success);
        this.replace(item.listing.id, updated.status, updated.rejectionReason);
      },
      error: (error: unknown) => {
        this.working.set(false);
        const failure = toApiError(error);
        const fieldMessage = failure.fieldMessage('reason');
        if (status === 'REJECTED' && fieldMessage) {
          this.reasonError.set(fieldMessage);
          return;
        }
        this.toasts.error(failure.message);
        if (failure.status === 404 || failure.status === 422) {
          this.close();
          this.attempt.update((count) => count + 1); // the ad is not as the list showed it: show it as it is now
        }
      },
    });
  }

  /** Shows the listing in its new status without asking for the whole page again. */
  private replace(id: string, status: ListingStatus, rejectionReason: string | null): void {
    const state = this.state();
    if (state.kind !== 'ready') {
      return;
    }
    this.state.set({
      kind: 'ready',
      page: {
        ...state.page,
        content: state.page.content.map((item) =>
          item.listing.id === id
            ? { ...item, listing: { ...item.listing, status }, rejectionReason }
            : item,
        ),
      },
    });
  }
}
