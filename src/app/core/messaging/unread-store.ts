import { DOCUMENT } from '@angular/common';
import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, filter, fromEvent, interval, merge } from 'rxjs';
import { AuthSession } from '../auth/auth-session';
import { UnreadCounts } from '../models/messaging';
import { MessagingApi } from '../services/messaging-api';

/** How often the number on the Messages icon is refreshed while the tab is in front. */
export const UNREAD_POLL_MS = 30_000;

const NONE: UnreadCounts = { unreadMessages: 0, unreadConversations: 0 };

/**
 * How many conversations have something the signed-in person has not read: the number on the Messages icon in the header. It is asked once after sign-in, then every
 * half minute while the tab is in front (and at once when the tab comes back to the front), and emptied on sign-out. A chat that
 * marks its messages as read hands the answer it got to {@link apply}, so the number falls at once instead of at the next beat.
 *
 * A failed request keeps the number as it was: a badge that flickers to zero whenever the network blinks would be worse than a stale one.
 */
@Service()
export class UnreadStore {
  private readonly session = inject(AuthSession);
  private readonly api = inject(MessagingApi);
  private readonly document = inject(DOCUMENT);

  private readonly totals = signal<UnreadCounts>(NONE);

  /** In how many conversations something is unread (the number beside the icon). */
  readonly conversations = computed(() => this.totals().unreadConversations);
  /** How many messages are unread, in all. */
  readonly messages = computed(() => this.totals().unreadMessages);

  constructor() {
    effect(() => {
      if (this.session.isAuthenticated()) {
        untracked(() => this.refresh());
      } else {
        untracked(() => this.totals.set(NONE));
      }
    });

    merge(
      interval(UNREAD_POLL_MS),
      fromEvent(this.document, 'visibilitychange').pipe(filter(() => !this.document.hidden)),
    )
      .pipe(
        filter(() => this.session.isAuthenticated() && !this.document.hidden),
        exhaustMap(() => this.api.unreadCount().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((counts) => this.totals.set(counts));
  }

  /** Asks now. */
  refresh(): void {
    if (!this.session.isAuthenticated()) {
      return;
    }
    this.api.unreadCount().subscribe({
      next: (counts) => this.totals.set(counts),
      error: () => undefined,
    });
  }

  /** Takes the numbers from an answer that carries them (marking a conversation as read does). */
  apply(counts: UnreadCounts): void {
    if (this.session.isAuthenticated()) {
      this.totals.set(counts);
    }
  }
}
