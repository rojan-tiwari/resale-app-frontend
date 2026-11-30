import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { auditActionLabel } from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { AdminDashboard, DailyCount } from '../../core/models/dashboard';
import { AdminApi } from '../../core/services/admin-api';
import { BarList } from '../../shared/charts/bar-list';
import { ChartPoint, ColumnChart } from '../../shared/charts/column-chart';
import { StatTile } from '../../shared/charts/stat-tile';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly overview: AdminDashboard }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };

const MONTH_AND_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

/**
 * Days as chart columns. A day arrives as a Nepal calendar date (`2026-11-30`) and stays one: it is read as a plain date, never turned into a moment, so
 * no time zone can move it to the day before. The month is written under the first column and under the first of any month, and nowhere else.
 */
export function dayPoints(days: readonly DailyCount[]): readonly ChartPoint[] {
  return days.map((day, index) => {
    const date = new Date(`${day.date}T00:00:00Z`);
    const first = index === 0 || date.getUTCDate() === 1;
    return {
      label: MONTH_AND_DAY.format(date),
      axisLabel: String(date.getUTCDate()),
      ...(first && { axisNote: MONTH.format(date) }),
      value: day.count,
    };
  });
}

/**
 * The administrator's overview of the marketplace: first what needs somebody (reports waiting, ads waiting for review), then how many accounts, ads,
 * reports and conversations there are and what happened in the last seven days, the last two weeks day by day, the categories with the most ads and
 * the latest administrative actions. The figures are counted on the server and reused there for half a minute; the page says when they were counted.
 */
@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, StatTile, ColumnChart, BarList, NepalDatePipe],
  template: `
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-xl font-bold tracking-tight text-slate-900">Overview</h2>
      @if (overview(); as data) {
        <p class="text-sm text-slate-600">
          Counted
          <time [attr.datetime]="data.generatedAt">{{
            data.generatedAt | nepalDate: 'datetime'
          }}</time>
          <button
            type="button"
            class="ml-2 font-medium text-brand-700 underline underline-offset-2"
            (click)="retry()"
          >
            Count again
          </button>
        </p>
      }
    </div>

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div
            aria-busy="true"
            aria-label="Loading the overview"
            class="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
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
          @if (overview(); as data) {
            <section aria-labelledby="attention-heading">
              <h3 id="attention-heading" class="text-base font-bold text-slate-900">
                Waiting for you
              </h3>
              <div class="mt-3 grid gap-3 sm:grid-cols-2">
                <app-stat-tile
                  label="Reports waiting for a decision"
                  [value]="data.reports.open + data.reports.underReview"
                  [note]="data.reports.open + ' new, ' + data.reports.underReview + ' under review'"
                  [link]="['/admin', 'reports']"
                  [attention]="true"
                />
                <app-stat-tile
                  label="Ads waiting for review"
                  [value]="data.listings.pendingReview"
                  [link]="['/admin', 'listings']"
                  [attention]="true"
                />
              </div>
            </section>

            <section class="mt-8" aria-labelledby="accounts-heading">
              <h3 id="accounts-heading" class="text-base font-bold text-slate-900">Accounts</h3>
              <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
                <app-stat-tile
                  label="All accounts"
                  [value]="data.users.total"
                  [link]="['/admin', 'users']"
                />
                <app-stat-tile label="Active" [value]="data.users.active" />
                <app-stat-tile label="Suspended" [value]="data.users.suspended" />
                <app-stat-tile label="Administrators" [value]="data.users.administrators" />
                <app-stat-tile
                  label="Joined in the last 7 days"
                  [value]="data.users.joinedLast7Days"
                />
              </div>
            </section>

            <section class="mt-8" aria-labelledby="ads-heading">
              <h3 id="ads-heading" class="text-base font-bold text-slate-900">Ads</h3>
              <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
                <app-stat-tile
                  label="All ads"
                  [value]="data.listings.total"
                  [link]="['/admin', 'listings']"
                />
                <app-stat-tile label="Live" [value]="data.listings.live" />
                <app-stat-tile label="Sold" [value]="data.listings.sold" />
                <app-stat-tile label="Rejected" [value]="data.listings.rejected" />
                <app-stat-tile
                  label="Posted in the last 7 days"
                  [value]="data.listings.createdLast7Days"
                />
              </div>
            </section>

            <section class="mt-8" aria-labelledby="activity-heading">
              <h3 id="activity-heading" class="text-base font-bold text-slate-900">Activity</h3>
              <div class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
                <app-stat-tile
                  label="Reports handled in the last 7 days"
                  [value]="data.reports.handledLast7Days"
                />
                <app-stat-tile label="Conversations" [value]="data.messaging.conversations" />
                <app-stat-tile
                  label="Messages in the last 7 days"
                  [value]="data.messaging.messagesLast7Days"
                />
              </div>
              <div class="mt-6 grid gap-8 lg:grid-cols-2">
                <app-column-chart
                  class="card p-4"
                  title="New accounts per day"
                  [points]="signups()"
                  [unit]="{ singular: 'new account', plural: 'new accounts' }"
                />
                <app-column-chart
                  class="card p-4"
                  title="New ads per day"
                  [points]="listingsPerDay()"
                  [unit]="{ singular: 'new ad', plural: 'new ads' }"
                />
              </div>
            </section>

            <div class="mt-8 grid gap-8 lg:grid-cols-2">
              <section class="card p-4" aria-labelledby="categories-heading">
                <h3 id="categories-heading" class="text-base font-bold text-slate-900">
                  Categories with the most live ads
                </h3>
                @if (data.topCategories.length === 0) {
                  <p class="mt-3 text-sm text-slate-600">There are no live ads yet.</p>
                } @else {
                  <app-bar-list
                    class="mt-3"
                    title="Live ads per category"
                    [rows]="categoryRows()"
                  />
                }
              </section>

              <section class="card p-4" aria-labelledby="recent-heading">
                <div class="flex items-baseline justify-between gap-3">
                  <h3 id="recent-heading" class="text-base font-bold text-slate-900">
                    Latest actions
                  </h3>
                  <a
                    [routerLink]="['/admin', 'audit-log']"
                    class="text-sm font-medium text-brand-700 underline underline-offset-2"
                    >The whole trail</a
                  >
                </div>
                @if (data.recentActivity.length === 0) {
                  <p class="mt-3 text-sm text-slate-600">
                    No administrative action has been taken yet.
                  </p>
                } @else {
                  <ul class="mt-3 divide-y divide-slate-100">
                    @for (entry of data.recentActivity; track entry.id) {
                      <li class="py-2 text-sm">
                        <p class="font-medium text-slate-900">{{ action(entry.action) }}</p>
                        <p class="text-slate-600">
                          {{ entry.actorEmail ?? 'the system' }} ·
                          <time [attr.datetime]="entry.createdAt">{{
                            entry.createdAt | nepalDate: 'datetime'
                          }}</time>
                        </p>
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
  `,
})
export class AdminDashboardPage {
  private readonly api = inject(AdminApi);

  protected readonly placeholders = [1, 2, 3, 4];
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  constructor() {
    toObservable(this.attempt)
      .pipe(
        switchMap(() =>
          this.api.dashboard().pipe(
            map((overview): State => ({ kind: 'ready', overview })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            // Counting again keeps what is on screen until the new figures arrive: no flash of placeholders, no jump.
            startWith(this.state().kind === 'ready' ? this.state() : LOADING),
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
  protected readonly signups = computed(() => dayPoints(this.overview()?.signupsByDay ?? []));
  protected readonly listingsPerDay = computed(() =>
    dayPoints(this.overview()?.listingsByDay ?? []),
  );
  protected readonly categoryRows = computed(() =>
    (this.overview()?.topCategories ?? []).map((category) => ({
      name: category.name,
      value: category.liveListings,
    })),
  );

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected action = auditActionLabel;
}
