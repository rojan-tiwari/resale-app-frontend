import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FavoritesStore } from './core/favorites/favorites-store';
import { Footer } from './layout/footer/footer';
import { Header } from './layout/header/header';
import { ToastOutlet } from './shared/components/toast-outlet';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Header, Footer, ToastOutlet],
  host: { class: 'flex min-h-screen flex-col' },
  template: `
    <a href="#main" class="skip-link">Skip to main content</a>
    <app-header />
    <main id="main" tabindex="-1" class="flex-1 focus:outline-none">
      <router-outlet />
    </main>
    <app-footer />
    <nav class="mobile-market-nav" aria-label="Marketplace">
      @for (item of shortcuts; track item.url) {
        <a
          [routerLink]="item.url"
          routerLinkActive="text-brand-700"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
          class="flex flex-col items-center justify-center gap-1 text-xs font-semibold"
        >
          <svg
            class="size-6"
            [class.sell-icon]="item.url === '/listings/new'"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path [attr.d]="item.path" />
          </svg>
          {{ item.label }}
        </a>
      }
    </nav>
    <app-toasts />
  `,
})
export class App {
  protected readonly shortcuts = [
    { url: '/', label: 'Home', path: 'M3 10l9-8 9 8v11h-7v-7h-4v7H3z' },
    { url: '/favorites', label: 'Saved', path: 'M12 21 4 13C-3 6 7 0 12 7 17 0 27 6 20 13Z' },
    { url: '/listings/new', label: 'Sell', path: 'M12 4v16M4 12h16' },
    { url: '/messages', label: 'Chat', path: 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5' },
    {
      url: '/profile',
      label: 'You',
      path: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
    },
  ];
  // Created right away so it starts loading the saved ads as soon as a session is restored, whichever page is open first.
  protected readonly favorites = inject(FavoritesStore);
}
