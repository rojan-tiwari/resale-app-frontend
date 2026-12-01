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
import { NotificationStore } from '../../core/notifications/notification-store';
import { whenLabel } from '../../core/messaging/when-label';
import { ApiError, toApiError } from '../../core/models/api-error';
import { NotificationItem, notificationLink } from '../../core/models/notification';
import { Page } from '../../core/models/page';
import { Toasts } from '../../core/notifications/toasts';
import { NotificationApi } from '../../core/services/notification-api';
import { Pager } from '../../shared/components/pager';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<NotificationItem> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;

/** How often the open page looks for news, while its tab is in front. */
export const NOTIFICATIONS_REFRESH_MS = 30_000;

/**
 * The signed-in person's notifications, newest first: a new message, an ad approved, rejected or taken down by a moderator, the outcome of a
 * report they filed. Unread ones are marked (with words, not only a colour). Opening one that leads somewhere marks it read; the rest have a
 * "Mark as read" button, and every one can be deleted. "Mark all as read" and an "Unread only" filter keep a long list manageable.
 */
@Component({
  selector: 'app-notifications',
  imports: [RouterLink, Pager],
  template: `
    <section class="container-page max-w-3xl py-8 sm:py-10">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Notifications</h1>
        <button
          type="button"
          class="btn btn-secondary"
          [disabled]="store.unread() === 0 || markingAll()"
          (click)="markAll()"
        >
          {{ markingAll() ? 'Marking…' : 'Mark all as read' }}
        </button>
      </div>

      <div class="mt-4 flex gap-2" role="group" aria-label="Show">
        <button
          type="button"
          class="btn"
          [class.btn-primary]="!unreadOnly()"
          [class.btn-secondary]="unreadOnly()"
          [attr.aria-pressed]="!unreadOnly()"
          (click)="show(false)"
        >
          All
        </button>
        <button
          type="button"
          class="btn"
          [class.btn-primary]="unreadOnly()"
          [class.btn-secondary]="!unreadOnly()"
          [attr.aria-pressed]="unreadOnly()"
          (click)="show(true)"
        >
          Unread only
        </button>
      </div>

      <div class="mt-6" aria-live="polite">
        @switch (state().kind) {
          @case ('loading') {
            <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading your notifications">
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
            @if (items().length === 0) {
              <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                <h2 class="text-lg font-semibold text-slate-900">
                  {{ unreadOnly() ? 'Nothing unread' : 'No notifications yet' }}
                </h2>
                <p class="mt-1 text-sm text-slate-600">
                  {{
                    unreadOnly()
                      ? 'You have read everything.'
                      : 'New messages, decisions on your ads and answers to your reports appear here.'
                  }}
                </p>
              </div>
            } @else {
              <ul class="space-y-3">
                @for (item of items(); track item.id) {
                  <li class="card flex flex-wrap items-start gap-3 p-4">
                    <div class="min-w-0 flex-1">
                      <h2
                        class="text-base text-slate-900"
                        [class.font-semibold]="!item.read"
                        [class.font-medium]="item.read"
                      >
                        @if (linkOf(item); as target) {
                          <a
                            [routerLink]="target"
                            class="underline-offset-2 hover:underline"
                            (click)="opened(item)"
                            >{{ item.title }}</a
                          >
                        } @else {
                          {{ item.title }}
                        }
                        @if (!item.read) {
                          <span class="badge badge-brand ml-2 align-middle">New</span>
                        }
                      </h2>
                      @if (item.body) {
                        <p class="mt-1 text-sm break-words text-slate-700">{{ item.body }}</p>
                      }
                      <time
                        class="mt-1 block text-xs text-slate-600"
                        [attr.datetime]="item.createdAt"
                        >{{ when(item.createdAt) }}</time
                      >
                    </div>
                    <div class="flex shrink-0 gap-2">
                      @if (!item.read) {
                        <button
                          type="button"
                          class="btn btn-ghost"
                          [attr.aria-label]="'Mark as read: ' + item.title"
                          (click)="markRead(item)"
                        >
                          Mark as read
                        </button>
                      }
                      <button
                        type="button"
                        class="btn btn-ghost"
                        [attr.aria-label]="'Delete: ' + item.title"
                        [disabled]="busy().has(item.id)"
                        (click)="remove(item)"
                      >
                        Delete
                      </button>
                    </div>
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
export class Notifications {
  private readonly api = inject(NotificationApi);
  private readonly document = inject(DOCUMENT);
  private readonly toasts = inject(Toasts);
  protected readonly store = inject(NotificationStore);

  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly pageIndex = signal(0);
  protected readonly unreadOnly = signal(false);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);
  protected readonly markingAll = signal(false);
  /** Notifications whose deletion is under way, so a second click cannot send it twice. */
  protected readonly busy = signal<ReadonlySet<string>>(new Set());

  constructor() {
    toObservable(
      computed(() => ({
        page: this.pageIndex(),
        unread: this.unreadOnly(),
        attempt: this.attempt(),
      })),
    )
      .pipe(
        switchMap(({ page, unread }) =>
          this.api.list(page, PAGE_SIZE, unread).pipe(
            map((result): State => ({ kind: 'ready', page: result })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));

    // The open page keeps itself up to date, quietly: no loading placeholders, and a failed check leaves the list as it is. An answer for a page
    // or a filter the person has already left is dropped.
    interval(NOTIFICATIONS_REFRESH_MS)
      .pipe(
        filter(() => this.state().kind === 'ready' && !this.document.hidden),
        exhaustMap(() => {
          const page = this.pageIndex();
          const unread = this.unreadOnly();
          return this.api.list(page, PAGE_SIZE, unread).pipe(
            map((result) => ({ page, unread, result })),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, unread, result }) => {
        if (
          page === this.pageIndex() &&
          unread === this.unreadOnly() &&
          this.state().kind === 'ready'
        ) {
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
  protected readonly items = computed(() => this.page().content);
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected show(unreadOnly: boolean): void {
    if (this.unreadOnly() !== unreadOnly) {
      this.unreadOnly.set(unreadOnly);
      this.pageIndex.set(0);
    }
  }

  protected linkOf(item: NotificationItem): readonly string[] | null {
    return notificationLink(item);
  }

  protected when(iso: string): string {
    return whenLabel(iso);
  }

  /** The person followed the link: it counts as read. The page they go to does not wait for this. */
  protected opened(item: NotificationItem): void {
    if (!item.read) {
      this.markRead(item);
    }
  }

  protected markRead(item: NotificationItem): void {
    this.api.markRead(item.id).subscribe({
      next: (updated) => {
        this.replace(updated);
        this.store.change(-1);
      },
      error: (error: unknown) => this.toasts.error(toApiError(error).message),
    });
  }

  protected markAll(): void {
    if (this.markingAll()) {
      return;
    }
    this.markingAll.set(true);
    this.api.markAllRead().subscribe({
      next: (left) => {
        this.markingAll.set(false);
        this.store.set(left.unread);
        this.attempt.update((count) => count + 1); // the list as the server has it now (the filter may hide what was just read)
      },
      error: (error: unknown) => {
        this.markingAll.set(false);
        this.toasts.error(toApiError(error).message);
      },
    });
  }

  protected remove(item: NotificationItem): void {
    if (this.busy().has(item.id)) {
      return;
    }
    this.busy.update((ids) => new Set(ids).add(item.id));
    this.api.delete(item.id).subscribe({
      next: () => {
        this.busy.update((ids) => {
          const rest = new Set(ids);
          rest.delete(item.id);
          return rest;
        });
        if (!item.read) {
          this.store.change(-1);
        }
        this.dropped(item);
      },
      error: (error: unknown) => {
        this.busy.update((ids) => {
          const rest = new Set(ids);
          rest.delete(item.id);
          return rest;
        });
        this.toasts.error(toApiError(error).message);
      },
    });
  }

  /** Takes the answer for one notification into the list without asking for the whole page again. */
  private replace(updated: NotificationItem): void {
    const state = this.state();
    if (state.kind !== 'ready') {
      return;
    }
    // In the "unread only" view a notification that was just read leaves the list.
    const content = state.page.content
      .map((item) => (item.id === updated.id ? updated : item))
      .filter((item) => !(this.unreadOnly() && item.read));
    this.state.set({ kind: 'ready', page: { ...state.page, content } });
  }

  /** Removes a deleted notification from the list; when that empties a page that is not the first, the one before it is shown instead. */
  private dropped(item: NotificationItem): void {
    const state = this.state();
    if (state.kind !== 'ready') {
      return;
    }
    const content = state.page.content.filter((other) => other.id !== item.id);
    if (content.length === 0 && state.page.page > 0) {
      this.pageIndex.set(state.page.page - 1);
      return;
    }
    this.state.set({
      kind: 'ready',
      page: { ...state.page, content, totalElements: Math.max(0, state.page.totalElements - 1) },
    });
  }
}
