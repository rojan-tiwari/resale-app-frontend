import { AdminUser } from '../core/models/admin';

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
