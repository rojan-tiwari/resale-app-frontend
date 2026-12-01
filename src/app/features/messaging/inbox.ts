import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  EMPTY,
  catchError,
  exhaustMap,
  filter,
  interval,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { whenLabel } from '../../core/messaging/when-label';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Conversation } from '../../core/models/messaging';
import { Page } from '../../core/models/page';
import { MessagingApi } from '../../core/services/messaging-api';
import { Pager } from '../../shared/components/pager';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<Conversation> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;

/** How often the open inbox looks for news, while its tab is in front. */
export const INBOX_REFRESH_MS = 30_000;

/**
 * The signed-in person's conversations, as buyer and as seller, the most recently active first. Each row shows the other person, the ad, a preview of the last message and
 * how many messages are unread; it links to the chat. A sold ad keeps its row (marked as sold), and an ad that was taken down says so, because the person may still want to read what was agreed.
 */
@Component({
  selector: 'app-inbox',
  imports: [RouterLink, Pager],
  template: `
    <section class="container-page max-w-3xl py-8 sm:py-10">
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Messages</h1>

      <div class="mt-6" aria-live="polite">
        @switch (state().kind) {
          @case ('loading') {
            <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading your messages">
              @for (placeholder of placeholders; track placeholder) {
                <div class="skeleton h-20" aria-hidden="true"></div>
              }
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
            @if (conversations().length === 0) {
              <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                <h2 class="text-lg font-semibold text-slate-900">No messages yet</h2>
                <p class="mt-1 text-sm text-slate-600">
                  When you write to a seller, or somebody asks about your ad, the conversation
                  appears here.
                </p>
                <a routerLink="/search" class="btn btn-primary mt-4">Browse ads</a>
              </div>
            } @else {
              <ul class="space-y-3">
                @for (conversation of conversations(); track conversation.id) {
                  <li>
                    <a
                      [routerLink]="['/messages', conversation.id]"
                      class="card card-interactive flex items-start gap-3 p-3"
                    >
                      <span
                        class="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-600"
                        aria-hidden="true"
                      >
                        @if (conversation.listing?.primaryImage; as photo) {
                          <img
                            [src]="photo.url"
                            alt=""
                            loading="lazy"
                            decoding="async"
                            class="absolute inset-0 size-full object-cover"
                          />
                        } @else {
                          <svg
                            class="size-7"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                          >
                            <rect x="3" y="4" width="18" height="16" rx="2" />
                            <circle cx="9" cy="10" r="1.6" />
                            <path d="m4 18 5-5 3 3 3-3 5 5" />
                          </svg>
                        }
                      </span>

                      <span class="min-w-0 flex-1">
                        <span class="flex items-baseline justify-between gap-2">
                          <h2 class="truncate font-semibold text-slate-900">
                            {{ personName(conversation) }}
                          </h2>
                          <time
                            class="shrink-0 text-xs text-slate-600"
                            [attr.datetime]="conversation.lastMessageAt"
                            >{{ when(conversation.lastMessageAt) }}</time
                          >
                        </span>
                        <span class="mt-0.5 flex items-center gap-2 text-sm text-slate-700">
                          <span class="truncate">{{ adTitle(conversation) }}</span>
                          <span class="badge badge-neutral shrink-0">{{
                            conversation.myRole === 'SELLER' ? 'Selling' : 'Buying'
                          }}</span>
                          @if (adNote(conversation); as note) {
                            <span class="badge badge-danger shrink-0">{{ note }}</span>
                          }
                        </span>
                        <span class="mt-1 flex items-center gap-2">
                          <span
                            class="truncate text-sm"
                            [class]="
                              conversation.unreadCount > 0
                                ? 'font-semibold text-slate-900'
                                : 'text-slate-600'
                            "
                            >{{ preview(conversation) }}</span
                          >
                          @if (conversation.unreadCount > 0) {
                            <span class="badge badge-brand ml-auto shrink-0" aria-hidden="true">{{
                              conversation.unreadCount
                            }}</span>
                            <span class="sr-only"
                              >, {{ conversation.unreadCount }} unread
                              {{ conversation.unreadCount === 1 ? 'message' : 'messages' }}</span
                            >
                          }
                        </span>
                      </span>
                    </a>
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
    </section>
  `,
})
export class Inbox {
  private readonly api = inject(MessagingApi);
  private readonly document = inject(DOCUMENT);

  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly pageIndex = signal(0);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  constructor() {
    toObservable(computed(() => ({ page: this.pageIndex(), attempt: this.attempt() })))
      .pipe(
        switchMap(({ page }) =>
          this.api.list(page, PAGE_SIZE).pipe(
            map((result): State => ({ kind: 'ready', page: result })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));

    // The open inbox keeps itself up to date, quietly: no loading placeholders, and a failed check leaves the list as it is. An answer for a page the
    // person has already left is dropped, so a slow one cannot replace the page they are on.
    interval(INBOX_REFRESH_MS)
      .pipe(
        filter(() => this.state().kind === 'ready' && !this.document.hidden),
        exhaustMap(() => {
          const page = this.pageIndex();
          return this.api.list(page, PAGE_SIZE).pipe(
            map((result) => ({ page, result })),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, result }) => {
        if (page === this.pageIndex() && this.state().kind === 'ready') {
          this.state.set({ kind: 'ready', page: result });
        }
      });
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
  protected readonly conversations = computed(() => this.page().content);
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  /** A suspended or deleted account has no name; the conversation stays readable under a neutral one. */
  protected personName(conversation: Conversation): string {
    return conversation.otherMember.displayName ?? 'Former member';
  }

  protected adTitle(conversation: Conversation): string {
    return conversation.listing?.title ?? 'This ad is no longer available';
  }

  /** What happened to the ad, when it is not for sale any more. */
  protected adNote(conversation: Conversation): string {
    if (conversation.listingAvailable) {
      return '';
    }
    return conversation.listing === null ? 'Taken down' : 'Sold';
  }

  protected preview(conversation: Conversation): string {
    const last = conversation.lastMessage;
    if (!last) {
      return 'No messages yet';
    }
    return (last.mine ? 'You: ' : '') + last.text;
  }

  protected when(iso: string): string {
    return whenLabel(iso);
  }
}
