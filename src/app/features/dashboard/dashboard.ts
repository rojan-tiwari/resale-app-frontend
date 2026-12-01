import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiError, toApiError } from '../../core/models/api-error';
import { ListingCounts, MemberDashboard } from '../../core/models/dashboard';
import { ListingStatus } from '../../core/models/listing';
import { DashboardApi } from '../../core/services/dashboard-api';
import { StatTile } from '../../shared/charts/stat-tile';
import { ListingCard } from '../../shared/components/listing-card';
import { statusBadgeClass, statusLabel } from '../../shared/listing/listing-labels';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly overview: MemberDashboard }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };

/** The statuses the member's ads are listed by, in the order a seller thinks of them. */
const STATUS_ROWS: readonly {
  readonly status: ListingStatus;
  readonly key: keyof ListingCounts;
}[] = [
  { status: 'ACTIVE', key: 'active' },
  { status: 'RESERVED', key: 'reserved' },
  { status: 'PENDING_REVIEW', key: 'pendingReview' },
  { status: 'DRAFT', key: 'draft' },
  { status: 'REJECTED', key: 'rejected' },
  { status: 'SOLD', key: 'sold' },
  { status: 'ARCHIVED', key: 'archived' },
];

/**
 * The signed-in person's overview: how their ads are doing (live ads, views, how many people saved them), what needs their attention (messages and
 * notifications they have not read, ads that were rejected) and their newest ads. Each number that can be acted on leads there.
 */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, StatTile, ListingCard],
  template: `
    <section class="container-page py-8 sm:py-10">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {{ greeting() }}
        </h1>
        <a routerLink="/listings/new" class="btn btn-primary">Post an ad</a>
      </div>

      <div class="mt-6" aria-live="polite">
        @switch (state().kind) {
          @case ('loading') {
            <div role="status" aria-busy="true" aria-label="Loading your dashboard">
              <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
                @for (placeholder of placeholders; track placeholder) {
                  <div class="skeleton h-24" aria-hidden="true"></div>
                }
              </div>
            </div>
          }
          @case ('error') {
            <div class="card p-6" role="alert">
              <p class="text-sm text-slate-700">{{ errorMessage() }}</p>
              <button type="button" class="btn btn-primary mt-4" (click)="retry()">
                Try again
              </button>
            </div>
          }
          @case ('ready') {
            @if (overview(); as data) {
              @if (data.listings.rejected > 0) {
                <p
                  class="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
                  role="status"
                >
                  {{ data.listings.rejected }}
                  {{ data.listings.rejected === 1 ? 'of your ads was' : 'of your ads were' }}
                  rejected by a moderator.
                  <a routerLink="/listings/mine" class="font-semibold underline underline-offset-2"
                    >See why and fix {{ data.listings.rejected === 1 ? 'it' : 'them' }}</a
                  >.
                </p>
              }

              <h2 class="sr-only">At a glance</h2>
              <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <app-stat-tile
                  label="Live ads"
                  [value]="data.listings.active + data.listings.reserved"
                  [note]="liveNote(data)"
                  [link]="['/listings', 'mine']"
                />
                <app-stat-tile label="Views of your ads" [value]="data.totalViews" />
                <app-stat-tile
                  label="Saved by other people"
                  [value]="data.favouritesReceived"
                  note="Times your live ads were saved"
                />
                <app-stat-tile
                  label="Unread messages"
                  [value]="data.unreadMessages"
                  [note]="conversationsNote(data)"
                  [link]="['/messages']"
                  [attention]="true"
                />
                <app-stat-tile
                  label="Unread notifications"
                  [value]="data.unreadNotifications"
                  [link]="['/notifications']"
                />
              </div>

              <div class="mt-8 grid gap-8 lg:grid-cols-[18rem_1fr]">
                <section aria-labelledby="by-status-heading">
                  <h2 id="by-status-heading" class="text-lg font-bold text-slate-900">
                    Your ads by status
                  </h2>
                  <ul
                    class="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white"
                  >
                    @for (row of statusRows; track row.status) {
                      <li class="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <span class="badge" [class]="badge(row.status)">{{
                          label(row.status)
                        }}</span>
                        <span class="font-semibold text-slate-900 tabular-nums">{{
                          data.listings[row.key]
                        }}</span>
                      </li>
                    }
                  </ul>
                  <p class="mt-2 text-sm text-slate-600">
                    {{ data.listings.total }} {{ data.listings.total === 1 ? 'ad' : 'ads' }} in all.
                    You have saved {{ data.savedByMe }}
                    {{ data.savedByMe === 1 ? 'ad' : 'ads' }} (<a
                      routerLink="/favorites"
                      class="font-medium text-brand-700 underline underline-offset-2"
                      >see them</a
                    >).
                  </p>
                </section>

                <section aria-labelledby="recent-heading">
                  <div class="flex items-baseline justify-between gap-3">
                    <h2 id="recent-heading" class="text-lg font-bold text-slate-900">
                      Your newest ads
                    </h2>
                    <a
                      routerLink="/listings/mine"
                      class="text-sm font-medium text-brand-700 underline underline-offset-2"
                      >All your ads</a
                    >
                  </div>
                  @if (data.recentListings.length === 0) {
                    <div
                      class="mt-3 rounded-xl border border-dashed border-slate-300 p-8 text-center"
                    >
                      <h3 class="text-base font-semibold text-slate-900">
                        You have not posted an ad yet
                      </h3>
                      <p class="mt-1 text-sm text-slate-600">
                        An ad takes a few minutes: a title, a price and a photo.
                      </p>
                      <a routerLink="/listings/new" class="btn btn-primary mt-4"
                        >Post your first ad</a
                      >
                    </div>
                  } @else {
                    <ul class="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      @for (ad of data.recentListings; track ad.id) {
                        <li>
                          <app-listing-card
                            [listing]="ad"
                            [showStatus]="true"
                            [favoritable]="false"
                          />
                        </li>
                      }
                    </ul>
                  }
                </section>
              </div>
            }
          }
        }
      </div>
    </section>
  `,
})
export class Dashboard {
  private readonly api = inject(DashboardApi);
  private readonly session = inject(AuthSession);

  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly statusRows = STATUS_ROWS;
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  constructor() {
    toObservable(this.attempt)
      .pipe(
        switchMap(() =>
          this.api.mine().pipe(
            map((overview): State => ({ kind: 'ready', overview })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected readonly overview = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.overview : null;
  });
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });
  protected readonly greeting = computed(() => {
    const name = this.session.user()?.displayName;
    return name ? `Hello, ${name}` : 'Your dashboard';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected label(status: ListingStatus): string {
    return statusLabel(status);
  }

  protected badge(status: ListingStatus): string {
    return statusBadgeClass(status);
  }

  protected liveNote(data: MemberDashboard): string {
    const reserved = data.listings.reserved;
    return reserved > 0
      ? `${data.listings.active} for sale, ${reserved} reserved`
      : 'Visible to everybody';
  }

  protected conversationsNote(data: MemberDashboard): string {
    const count = data.unreadConversations;
    return count === 0
      ? 'Nothing to answer'
      : `In ${count} ${count === 1 ? 'conversation' : 'conversations'}`;
  }
}
