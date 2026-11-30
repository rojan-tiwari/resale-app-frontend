import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthSession } from '../../core/auth/auth-session';
import { FavoritesStore } from '../../core/favorites/favorites-store';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { Logo } from '../../shared/components/logo';
import { CategoryNav } from './category-nav';
import { LocationPicker } from './location-picker';
import { SearchBar } from './search-bar';
import { UserMenu } from './user-menu';

/**
 * Site header, in up to three rows. First the brand, the heart for saved ads, the Messages icon, "Post an ad" and the account area ("Sign in" and
 * "Create account" for visitors, the user menu for signed-in people); on a wide screen (from 1024px) the keyword search and the place picker share
 * that row. Below that they have a row of their own, so the search is never squeezed: tablets and phones alike. Then a strip of category links.
 * The heart and the Messages icon each show a number laid over their corner (saved ads, conversations with something unread), so the row does not grow with it.
 * A signed-in person also has a bell for their notifications, with its own number. On phones the brand shows only its mark and "Create account" is hidden so "Sign in" fits (the logo
 * links home, and the sign-in page links to registration). The header sticks to the top only from 1024px: three rows would cover too much of a smaller screen.
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, Logo, UserMenu, SearchBar, CategoryNav, LocationPicker],
  host: {
    role: 'banner',
    class: 'z-40 block border-b border-slate-200 bg-white/95 backdrop-blur lg:sticky lg:top-0',
  },
  template: `
    <div class="container-page flex h-16 items-center gap-3">
      <a routerLink="/" class="shrink-0 rounded-lg" aria-label="ResaleMarket, go to the home page">
        <app-logo [name]="appName" [compact]="true" />
      </a>

      <app-search-bar class="hidden min-w-0 flex-1 lg:block" />

      <nav aria-label="Primary" class="ml-auto flex shrink-0 items-center gap-1">
        @if (apiDocsUrl) {
          <a [href]="apiDocsUrl" target="_blank" rel="noopener" class="nav-link hidden lg:block">
            API docs<span class="sr-only"> (opens in a new tab)</span>
          </a>
        }
        <app-location-picker class="hidden lg:block" />
        <a
          routerLink="/favorites"
          routerLinkActive="bg-brand-50 text-brand-800"
          class="nav-link relative flex items-center gap-1 max-sm:px-2"
          [attr.aria-label]="favoritesLabel()"
        >
          <svg
            class="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M12 20.5s-7.4-4.5-9.3-9.1C1.5 8.5 3.1 5.5 6.2 5.5c1.9 0 3.3 1 4.1 2.4.4.6 1.1.6 1.4 0 .8-1.4 2.2-2.4 4.1-2.4 3.1 0 4.7 3 3.5 5.9-1.9 4.6-9.3 9.1-9.3 9.1Z"
            />
          </svg>
          @if (favorites.count() > 0) {
            <span class="badge-counter" aria-hidden="true">{{ favorites.count() }}</span>
          }
        </a>
        <a
          routerLink="/messages"
          routerLinkActive="bg-brand-50 text-brand-800"
          class="nav-link relative flex items-center gap-1 max-sm:px-2"
          [attr.aria-label]="messagesLabel()"
        >
          <svg
            class="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M4 5.5h16a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-8l-4.5 3.5V17H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z"
            />
          </svg>
          @if (unread.conversations() > 0) {
            <span class="badge-counter" aria-hidden="true">{{ unreadBadge() }}</span>
          }
        </a>
        @if (session.status() === 'authenticated') {
          <a
            routerLink="/notifications"
            routerLinkActive="bg-brand-50 text-brand-800"
            class="nav-link relative flex items-center gap-1 max-sm:px-2"
            [attr.aria-label]="notificationsLabel()"
          >
            <svg
              class="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linejoin="round"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" />
              <path d="M10 19a2 2 0 0 0 4 0" />
            </svg>
            @if (notifications.unread() > 0) {
              <span class="badge-counter" aria-hidden="true">{{ notificationsBadge() }}</span>
            }
          </a>
        }
        <a routerLink="/listings/new" class="btn btn-primary ml-1 whitespace-nowrap max-sm:px-3">
          <span class="sm:hidden">Post ad</span><span class="max-sm:hidden">Post an ad</span>
        </a>
        @switch (session.status()) {
          @case ('authenticated') {
            <app-user-menu />
          }
          @case ('anonymous') {
            <a routerLink="/auth/login" class="nav-link max-sm:px-2">Sign in</a>
            <a routerLink="/auth/register" class="btn btn-secondary ml-1 max-md:hidden"
              >Create account</a
            >
          }
          @default {
            <!-- Placeholder while the session is being restored, so the header does not jump. -->
            <span class="skeleton ml-2 h-10 w-28" aria-hidden="true"></span>
          }
        }
      </nav>
    </div>

    <div class="container-page flex items-center gap-2 pb-3 lg:hidden">
      <app-search-bar class="min-w-0 flex-1" />
      <app-location-picker />
    </div>

    <div class="border-t border-slate-100">
      <div class="container-page">
        <app-category-nav />
      </div>
    </div>
  `,
})
export class Header {
  protected readonly session = inject(AuthSession);
  protected readonly favorites = inject(FavoritesStore);
  protected readonly unread = inject(UnreadStore);
  protected readonly notifications = inject(NotificationStore);
  protected readonly appName = environment.appName;
  protected readonly apiDocsUrl = environment.apiDocsUrl;

  /** The number beside the Messages icon: how many conversations have something unread, at most "99+". */
  protected unreadBadge(): string {
    const count = this.unread.conversations();
    return count > 99 ? '99+' : String(count);
  }

  protected messagesLabel(): string {
    const count = this.unread.conversations();
    if (count === 0) {
      return 'Messages';
    }
    return `Messages, ${count} ${count === 1 ? 'conversation' : 'conversations'} with unread messages`;
  }

  /** The number beside the bell: how many notifications are unread, at most "99+". */
  protected notificationsBadge(): string {
    const count = this.notifications.unread();
    return count > 99 ? '99+' : String(count);
  }

  protected notificationsLabel(): string {
    const count = this.notifications.unread();
    return count === 0 ? 'Notifications' : `Notifications, ${count} unread`;
  }

  protected favoritesLabel(): string {
    const count = this.favorites.count();
    return count > 0 ? `Favourites, ${count} saved` : 'Favourites';
  }
}
