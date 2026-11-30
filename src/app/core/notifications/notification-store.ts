import { DOCUMENT } from '@angular/common';
import { Service, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, filter, fromEvent, interval, merge } from 'rxjs';
import { AuthSession } from '../auth/auth-session';
import { NotificationApi } from '../services/notification-api';

/** How often the number on the bell is refreshed while the tab is in front. */
export const NOTIFICATION_POLL_MS = 30_000;

/**
 * How many notifications the signed-in person has not read: the number on the bell in the header. Asked once after sign-in, then every half minute
 * while the tab is in front (and at once when the tab comes back to the front), and emptied on sign-out. The notifications page and the chat hand
 * it what they know (`set`, `change`, `refresh`) so the number follows what the person just did instead of waiting for the next beat.
 *
 * A failed request keeps the number as it was: a bell that flickers to zero whenever the network blinks would be worse than a stale one.
 */
@Service()
export class NotificationStore {
  private readonly session = inject(AuthSession);
  private readonly api = inject(NotificationApi);
  private readonly document = inject(DOCUMENT);

  private readonly count = signal(0);

  /** How many notifications are unread. */
  readonly unread = this.count.asReadonly();

  constructor() {
    effect(() => {
      if (this.session.isAuthenticated()) {
        untracked(() => this.refresh());
      } else {
        untracked(() => this.count.set(0));
      }
    });

    merge(
      interval(NOTIFICATION_POLL_MS),
      fromEvent(this.document, 'visibilitychange').pipe(filter(() => !this.document.hidden)),
    )
      .pipe(
        filter(() => this.session.isAuthenticated() && !this.document.hidden),
        exhaustMap(() => this.api.unreadCount().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((answer) => this.count.set(answer.unread));
  }

  /** Asks now. */
  refresh(): void {
    if (!this.session.isAuthenticated()) {
      return;
    }
    this.api.unreadCount().subscribe({
      next: (answer) => this.count.set(answer.unread),
      error: () => undefined,
    });
  }

  /** Takes the number from an answer that carries it (marking everything as read does). */
  set(unread: number): void {
    if (this.session.isAuthenticated()) {
      this.count.set(Math.max(0, unread));
    }
  }

  /** Moves the number by what the person just did (reading one: -1). It never goes below zero. */
  change(delta: number): void {
    if (this.session.isAuthenticated()) {
      this.count.update((value) => Math.max(0, value + delta));
    }
  }
}
