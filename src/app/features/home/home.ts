import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, map } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { LocationPreference } from '../../core/location/location-preference';
import { toApiError } from '../../core/models/api-error';
import { ListingSummary } from '../../core/models/listing';
import { RecommendationBasis } from '../../core/models/search';
import { CategoryStore } from '../../core/services/category-store';
import { ListingApi } from '../../core/services/listing-api';
import { ListState } from '../../shared/components/listing-list';
import { HomeSection } from './home-section';

const SECTION_SIZE = 8;
const LOADING: ListState = { kind: 'loading' };

/**
 * The home page: the categories, and four lists of ads that load on their own — featured, recent, near
 * the chosen district and recommended — so one that fails or is slow never holds back the others. Featured, near-you and recommended
 * are left out when they have nothing to show; "recent" always appears.
 *
 * <p>"Near you" follows the place chosen in the header. "Recommended" depends on who is signed in (ads like the ones the person saved, or
 * what is popular) and is fetched again when the person signs in or out.
 */
@Component({
  selector: 'app-home',
  imports: [RouterLink, HomeSection],
  template: `
    <h1 class="sr-only">Buy and sell pre-loved things, close to home.</h1>
    <div class="container-page space-y-8 py-6">
      <section aria-labelledby="home-categories">
        <div class="mb-4 flex items-center justify-between">
          <h2 id="home-categories" class="text-lg font-bold tracking-tight">Browse by category</h2>
          <a routerLink="/categories" class="text-sm font-semibold text-brand-700 hover:underline"
            >All categories →</a
          >
        </div>
        @switch (categories.status()) {
          @case ('ready') {
            <ul class="flex gap-2 overflow-x-auto pb-2 snap-x lg:grid lg:grid-cols-7">
              @for (category of categories.tree(); track category.id) {
                <li class="w-28 shrink-0 snap-start lg:w-auto">
                  <a
                    [routerLink]="['/categories', category.slug]"
                    class="group flex h-full flex-col items-center gap-2 rounded-xl p-2 text-center text-xs font-medium text-slate-800 hover:bg-brand-50 sm:text-sm"
                  >
                    <span
                      class="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-100"
                      aria-hidden="true"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        class="size-6"
                        stroke="currentColor"
                        stroke-width="1.65"
                        stroke-linejoin="round"
                        stroke-linecap="round"
                        fill="none"
                      >
                        <path [attr.d]="icons[category.icon ?? ''] ?? icons['ellipsis']" />
                      </svg>
                    </span>
                    <span>{{ category.name }}</span>
                  </a>
                </li>
              }
            </ul>
          }
          @case ('error') {
            <p class="text-sm text-slate-700">
              The categories could not be loaded.
              <button
                type="button"
                class="font-medium text-brand-700 underline underline-offset-2"
                (click)="categories.retry()"
              >
                Try again
              </button>
            </p>
          }
          @default {
            <div
              class="flex gap-2 overflow-x-auto pb-2 snap-x lg:grid lg:grid-cols-7"
              aria-busy="true"
              aria-label="Loading categories"
            >
              @for (placeholder of placeholders; track placeholder) {
                <div class="skeleton h-16 w-28 shrink-0" aria-hidden="true"></div>
              }
            </div>
          }
        }
      </section>

      @let latest = recent();
      @if (latest.kind === 'ready' && latest.items.length === 0 && !showFeatured()) {
        <div
          class="flex items-center justify-between gap-4 rounded-3xl bg-brand-50 p-6 sm:px-10 sm:py-8"
        >
          <div>
            <p class="text-xs font-bold uppercase tracking-widest text-brand-700">
              ResaleMarket Nepal
            </p>
            <h2 class="mt-3 text-2xl font-bold tracking-tight sm:text-4xl">
              Give your things a second home.
            </h2>
            <p class="mt-2 text-slate-600">List an item for free and connect with buyers nearby.</p>
            <a routerLink="/listings/new" class="btn btn-primary mt-5">Post an ad</a>
          </div>
          <svg aria-hidden="true" viewBox="0 0 240 150" class="hidden w-56 shrink-0 sm:block">
            <ellipse cx="122" cy="135" rx="98" ry="7" fill="#b7e9d7" />
            <path fill="#047857" d="M55 49h113l14 85H42z" />
            <path
              d="M84 64V37a27 27 0 0 1 54 0v27"
              fill="none"
              stroke="#064e3b"
              stroke-width="7"
              stroke-linecap="round"
            />
            <path
              d="M91 91q19 26 40 0"
              stroke="white"
              stroke-width="5"
              fill="none"
              stroke-linecap="round"
            />
            <g transform="rotate(14 171 94)">
              <rect x="147" y="51" width="52" height="87" rx="10" fill="#102e30" />
              <rect x="151" y="55" width="44" height="79" rx="7" fill="#72e4bc" />
              <path d="M166 59h13" stroke="#102e30" stroke-width="4" stroke-linecap="round" />
            </g>
            <path
              fill="#eaa42d"
              d="m202 14 4 13 13 4-13 4-4 13-4-13-13-4 13-4zM30 53l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"
            />
          </svg>
        </div>
      }
      @if (showFeatured()) {
        <app-home-section
          heading="Featured ads"
          [state]="featured()"
          [seeAll]="{ path: '/search', query: { sort: 'newest' } }"
          (retry)="loadFeatured()"
        />
      }

      <app-home-section
        heading="Recently posted"
        [state]="recent()"
        emptyText="No ads have been posted yet. Be the first!"
        [seeAll]="{ path: '/search', query: { sort: 'newest' } }"
        (retry)="loadRecent()"
      />

      @if (place(); as chosen) {
        @if (showNear()) {
          <app-home-section
            [heading]="'Near ' + chosen.districtName"
            subtitle="Ads in the district you chose. Change it at the top of the page."
            [state]="near()"
            [seeAll]="{
              path: '/search',
              query: { provinceId: chosen.provinceId, districtId: chosen.districtId },
            }"
            (retry)="loadNear()"
          />
        }
      } @else {
        <section
          class="card flex flex-wrap items-center justify-between gap-3 p-5"
          aria-labelledby="home-near-prompt"
        >
          <div>
            <h2 id="home-near-prompt" class="text-lg font-semibold text-slate-900">
              See ads near you
            </h2>
            <p class="mt-0.5 text-sm text-slate-600">
              Choose your district with the location button at the top of the page.
            </p>
          </div>
          <a routerLink="/search" class="btn btn-secondary">Browse all ads</a>
        </section>
      }

      @if (showRecommended()) {
        <app-home-section
          [heading]="recommendedHeading()"
          [subtitle]="recommendedSubtitle()"
          [state]="recommended()"
          (retry)="loadRecommended()"
        />
      }
    </div>
  `,
})
export class Home {
  protected readonly icons: Record<string, string> = {
    smartphone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 17h2',
    laptop: 'M4 16V5h16v11M4 16h16l2 3H2z',
    tv: 'M3 5h18v13H3zM8 21h8',
    car: 'M3 11l3-6h12l3 6v7H3zM3 11h18M6 14h2m8 0h2M5 18v2m14-2v2',
    bike: 'M8 16a3.5 3.5 0 1 0 0 .1M23 16a3.5 3.5 0 1 0 0 .1M5 16l4-8h7l4 8M7 5h3m3-2h2l1 5-5 8H5L9 8',
    sofa: 'M5 10V6h14v4M3 10q3 0 3 4h12q0-4 3-4v9H3zM5 19v2m14-2v2',
    refrigerator: 'M5 2h14v20H5zM5 10h14M8 6v1m0 6v3',
    shirt: 'M8 3q4 6 8 0l6 4-3 5-2-1v10H7V11l-2 1-3-5z',
    book: 'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
    dumbbell: 'M6 6v12M3 9v6M18 6v12M21 9v6M6 12h12',
    guitar: 'M13 10l7-8 2 2-8 8q2 5-3 6-3 7-8 2-4-5 3-8 1-5 7-2zM10 14h.1',
    building: 'M4 22V2h11v20H4m11-13h5v13h-5M8 6h3M8 10h3m-3 4h3m-3 8v-4h3v4',
    home: 'M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7',
    ellipsis: 'M4 12h1m6 0h1m6 0h1',
  };

  private readonly listingApi = inject(ListingApi);
  private readonly session = inject(AuthSession);
  private readonly preference = inject(LocationPreference);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly categories = inject(CategoryStore);

  protected readonly placeholders = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly place = this.preference.place;

  protected readonly featured = signal<ListState>(LOADING);
  protected readonly recent = signal<ListState>(LOADING);
  protected readonly near = signal<ListState>(LOADING);
  protected readonly recommended = signal<ListState>(LOADING);
  private readonly basis = signal<RecommendationBasis>('POPULAR');

  /** Sections that are hidden when there is nothing to show (and while they load nothing is shown for them either). */
  protected readonly showFeatured = computed(() => this.hasContentOrIsLoading(this.featured()));
  protected readonly showNear = computed(() => this.hasContentOrIsLoading(this.near()));
  protected readonly showRecommended = computed(() =>
    this.hasContentOrIsLoading(this.recommended()),
  );

  protected readonly recommendedHeading = computed(() =>
    this.basis() === 'FAVOURITE_CATEGORIES' ? 'Recommended for you' : 'Popular right now',
  );
  protected readonly recommendedSubtitle = computed(() =>
    this.basis() === 'FAVOURITE_CATEGORIES'
      ? 'New ads in the categories of the ads you saved.'
      : 'The ads people have been looking at the most lately.',
  );

  private readonly running = new Map<string, Subscription>();

  constructor() {
    this.categories.load();
    this.loadFeatured();
    this.loadRecent();
    // "Near you" follows the chosen place; "recommended" follows who is signed in. Both start once their input is known.
    effect(() => {
      this.place();
      untracked(() => this.loadNear());
    });
    effect(() => {
      const status = this.session.status();
      if (status === 'authenticated' || status === 'anonymous') {
        untracked(() => this.loadRecommended());
      }
    });
    this.destroyRef.onDestroy(() =>
      this.running.forEach((subscription) => subscription.unsubscribe()),
    );
  }

  protected loadFeatured(): void {
    this.run('featured', this.featured, this.listingApi.featured(SECTION_SIZE));
  }

  protected loadRecent(): void {
    this.run('recent', this.recent, this.listingApi.recent(SECTION_SIZE));
  }

  protected loadNear(): void {
    const place = this.place();
    if (place === null) {
      this.running.get('near')?.unsubscribe();
      this.near.set(LOADING);
      return;
    }
    this.run(
      'near',
      this.near,
      this.listingApi
        .search({ districtId: place.districtId, sort: 'newest', size: SECTION_SIZE })
        .pipe(map((page) => page.content)),
    );
  }

  protected loadRecommended(): void {
    this.run(
      'recommended',
      this.recommended,
      this.listingApi.recommended(SECTION_SIZE).pipe(
        map((result) => {
          this.basis.set(result.basis);
          return result.listings;
        }),
      ),
    );
  }

  /** Loads one section, replacing a load of the same section that is still running (a slow old answer must not overwrite a new one). */
  private run(
    name: string,
    target: { set(state: ListState): void },
    source: Observable<readonly ListingSummary[]>,
  ): void {
    this.running.get(name)?.unsubscribe();
    target.set(LOADING);
    this.running.set(
      name,
      source.subscribe({
        next: (items) => target.set({ kind: 'ready', items }),
        error: (error: unknown) =>
          target.set({ kind: 'error', message: toApiError(error).message }),
      }),
    );
  }

  private hasContentOrIsLoading(state: ListState): boolean {
    return state.kind !== 'ready' || state.items.length > 0;
  }
}
