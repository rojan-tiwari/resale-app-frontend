import { NotificationItem } from '../core/models/notification';

/** Ready-made API answers for the notification specs: one place to keep them in step with the backend DTOs. */

export function notification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'n-1',
    type: 'LISTING_APPROVED',
    title: 'Your ad was approved',
    body: '"iPhone 13" is now live.',
    referenceType: 'LISTING',
    referenceId: 'l-1',
    read: false,
    readAt: null,
    createdAt: '2026-11-21T09:30:00Z',
    ...overrides,
  };
}
