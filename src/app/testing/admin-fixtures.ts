import { AdminListing, AdminUser } from '../core/models/admin';
import { summary } from './listing-fixtures';

/** Ready-made API answers for the administration specs: one place to keep them in step with the backend DTOs. */

export function adminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'u-1',
    email: 'sita.sharma@example.com',
    displayName: 'Sita Sharma',
    phone: null,
    status: 'ACTIVE',
    roles: ['ROLE_USER'],
    createdAt: '2026-10-20T08:15:00Z',
    lastLoginAt: '2026-11-29T10:00:00Z',
    lockedUntil: null,
    suspendedAt: null,
    suspensionReason: null,
    liveListings: 2,
    totalListings: 5,
    ...overrides,
  };
}

export function adminListing(overrides: Partial<AdminListing> = {}): AdminListing {
  return {
    listing: summary({ id: 'l-1', title: 'iPhone 13, 128 GB', status: 'ACTIVE' }),
    seller: {
      id: 'u-1',
      displayName: 'Sita Sharma',
      email: 'sita.sharma@example.com',
      status: 'ACTIVE',
    },
    rejectionReason: null,
    unhandledReports: 0,
    ...overrides,
  };
}
