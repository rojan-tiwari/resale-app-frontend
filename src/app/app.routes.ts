import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/guards/auth.guard';

/**
 * Every feature is lazy-loaded so the initial bundle stays small. Later phases add routes in the same style and
 * protect them with functional guards from core/guards.
 */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'ResaleMarket · Buy and sell second-hand in Nepal',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    // The Phase 1 connectivity check (browser -> API -> database). Public, like the ping it calls.
    path: 'status',
    title: 'Platform status · ResaleMarket',
    loadComponent: () => import('./features/home/status').then((m) => m.Status),
  },
  {
    // Search and filters. The whole search is in the address (?q=...&minPrice=...), so it can be shared.
    path: 'search',
    title: 'Search · ResaleMarket',
    loadComponent: () => import('./features/search/search').then((m) => m.Search),
  },
  {
    path: 'categories',
    pathMatch: 'full',
    title: 'All categories · ResaleMarket',
    loadComponent: () => import('./features/categories/categories').then((m) => m.Categories),
  },
  {
    // A category (and optionally a subcategory) is the search page with that category already chosen.
    path: 'categories/:slug',
    loadComponent: () => import('./features/search/search').then((m) => m.Search),
  },
  {
    path: 'categories/:slug/:sub',
    loadComponent: () => import('./features/search/search').then((m) => m.Search),
  },
  {
    // The signed-in person's overview of their ads. The guard is a convenience: the API refuses the call without a token.
    path: 'dashboard',
    canActivate: [authGuard],
    title: 'Your dashboard · ResaleMarket',
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'favorites',
    canActivate: [authGuard],
    title: 'Your favourites · ResaleMarket',
    loadComponent: () => import('./features/favorites/favorites').then((m) => m.Favorites),
  },
  {
    // The signed-in person's conversations. The guard is a convenience: the API refuses these calls without a token.
    path: 'messages',
    pathMatch: 'full',
    canActivate: [authGuard],
    title: 'Messages · ResaleMarket',
    loadComponent: () => import('./features/messaging/inbox').then((m) => m.Inbox),
  },
  {
    path: 'messages/:id',
    canActivate: [authGuard],
    title: 'Chat · ResaleMarket',
    loadComponent: () => import('./features/messaging/chat').then((m) => m.Chat),
  },
  {
    path: 'notifications',
    canActivate: [authGuard],
    title: 'Notifications · ResaleMarket',
    loadComponent: () =>
      import('./features/notifications/notifications').then((m) => m.Notifications),
  },
  {
    // Moderation and administration. The guard is a convenience: the API refuses every /admin call from anybody who is not an administrator.
    path: 'admin',
    canActivate: [adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    // The terms and the privacy notice: public, because people read them before they have an account.
    path: 'terms',
    title: 'Terms of use · ResaleMarket',
    loadComponent: () => import('./features/legal/terms').then((m) => m.Terms),
  },
  {
    path: 'privacy',
    title: 'Privacy notice · ResaleMarket',
    loadComponent: () => import('./features/legal/privacy').then((m) => m.Privacy),
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    // The signed-in person's own account. The guard is a convenience: the API refuses these calls without a token.
    path: 'profile',
    canActivate: [authGuard],
    loadChildren: () => import('./features/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
  },
  {
    // What anyone may see about a member (a seller's profile). Public, like the API endpoint behind it.
    path: 'users/:id',
    title: 'Member profile · ResaleMarket',
    loadComponent: () => import('./features/profile/public-profile').then((m) => m.PublicProfile),
  },
  {
    // Ads: reading one is public; posting, editing and "my ads" need a sign-in (see listings.routes.ts).
    path: 'listings',
    loadChildren: () =>
      import('./features/listings/listings.routes').then((m) => m.LISTINGS_ROUTES),
  },
  {
    path: '**',
    title: 'Page not found · ResaleMarket',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
