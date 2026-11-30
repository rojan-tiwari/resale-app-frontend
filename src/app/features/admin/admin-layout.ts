import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** The pages of the administration area, in the order they are offered. Each feature adds its own entry. */
export const ADMIN_PAGES: readonly { readonly path: string; readonly label: string }[] = [
  { path: 'dashboard', label: 'Overview' },
  { path: 'users', label: 'Accounts' },
  { path: 'listings', label: 'Listings' },
  { path: 'reports', label: 'Reports' },
  { path: 'categories', label: 'Categories' },
  { path: 'audit-log', label: 'Audit trail' },
];

/**
 * The frame of every administration page: a title, a row of links to the pages, and the page itself. The area is only reachable through
 * `adminGuard`, which is a convenience: the server refuses every `/admin` call from anybody who is not an administrator.
 */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <section class="container-page py-8 sm:py-10">
      <h1 class="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Administration</h1>
      <nav
        aria-label="Administration"
        class="mt-4 flex flex-wrap gap-x-1 border-b border-slate-200"
      >
        @for (page of pages; track page.path) {
          <a
            [routerLink]="['/admin', page.path]"
            routerLinkActive="border-brand-600 text-brand-800"
            ariaCurrentWhenActive="page"
            class="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
            >{{ page.label }}</a
          >
        }
      </nav>
      <div class="mt-6">
        <router-outlet />
      </div>
    </section>
  `,
})
export class AdminLayout {
  protected readonly pages = ADMIN_PAGES;
}
