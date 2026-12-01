import { AdminCategory, AdminListing, AdminReport, AdminUser } from '../core/models/admin';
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
    twoStepEnabled: false,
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

export function adminReport(overrides: Partial<AdminReport> = {}): AdminReport {
  return {
    id: 'r-1',
    reason: 'SCAM_FRAUD',
    description: 'Wants an advance payment',
    status: 'OPEN',
    createdAt: '2026-11-29T09:00:00Z',
    reviewedAt: null,
    resolutionNote: null,
    reporter: { id: 'u-5', displayName: 'Ram Thapa', email: 'ram@example.com', status: 'ACTIVE' },
    reviewer: null,
    listing: adminListing({ unhandledReports: 1 }),
    ...overrides,
  };
}

export function adminCategory(overrides: Partial<AdminCategory> = {}): AdminCategory {
  return {
    id: 1,
    parentId: null,
    name: 'Mobiles & Tablets',
    slug: 'mobiles-tablets',
    icon: 'smartphone',
    description: 'Phones, tablets and accessories',
    sortOrder: 10,
    active: true,
    liveListings: 12,
    children: [],
    ...overrides,
  };
}
