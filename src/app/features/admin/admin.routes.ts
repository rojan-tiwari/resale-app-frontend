import { Routes } from '@angular/router';

/**
 * The administration area, lazy-loaded under `/admin` behind `adminGuard` (see `app.routes.ts`). Every page is inside `AdminLayout`, which
 * adds the title and the links between the pages. The guard is a convenience: the server checks the role on every request.
 */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Overview · Administration · ResaleMarket',
        loadComponent: () => import('./admin-dashboard').then((m) => m.AdminDashboardPage),
      },
      {
        path: 'users',
        title: 'Accounts · Administration · ResaleMarket',
        loadComponent: () => import('./admin-users').then((m) => m.AdminUsers),
      },
      {
        path: 'listings',
        title: 'Listings · Administration · ResaleMarket',
        loadComponent: () => import('./admin-listings').then((m) => m.AdminListings),
      },
      {
        path: 'reports',
        title: 'Reports · Administration · ResaleMarket',
        loadComponent: () => import('./admin-reports').then((m) => m.AdminReports),
      },
      {
        path: 'categories',
        title: 'Categories · Administration · ResaleMarket',
        loadComponent: () => import('./admin-categories').then((m) => m.AdminCategories),
      },
      {
        path: 'audit-log',
        title: 'Audit trail · Administration · ResaleMarket',
        loadComponent: () => import('./audit-log').then((m) => m.AuditLog),
      },
    ],
  },
];
