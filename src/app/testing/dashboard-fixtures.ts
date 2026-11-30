import { AdminDashboard, DailyCount, MemberDashboard } from '../core/models/dashboard';
import { summary } from './listing-fixtures';

/** Ready-made API answers for the dashboard specs: one place to keep them in step with the backend DTOs. */

export function memberDashboard(overrides: Partial<MemberDashboard> = {}): MemberDashboard {
  return {
    listings: {
      draft: 1,
      pendingReview: 0,
      active: 3,
      reserved: 1,
      sold: 2,
      rejected: 0,
      archived: 4,
      total: 11,
    },
    totalViews: 250,
    favouritesReceived: 9,
    savedByMe: 6,
    unreadMessages: 5,
    unreadConversations: 2,
    unreadNotifications: 3,
    recentListings: [summary({ id: 'l-1', title: 'iPhone 13, 128 GB' })],
    ...overrides,
  };
}

/** `count` days ending on `last` (a Nepal date), the way the server sends them. */
export function days(counts: number[], last = '2026-11-30'): DailyCount[] {
  const end = new Date(`${last}T00:00:00Z`);
  return counts.map((count, index) => {
    const day = new Date(end);
    day.setUTCDate(end.getUTCDate() - (counts.length - 1 - index));
    return { date: day.toISOString().slice(0, 10), count };
  });
}

export function adminDashboard(overrides: Partial<AdminDashboard> = {}): AdminDashboard {
  return {
    generatedAt: '2026-11-30T09:00:00Z',
    users: { total: 95, active: 90, suspended: 4, administrators: 2, joinedLast7Days: 12 },
    listings: {
      total: 80,
      live: 45,
      pendingReview: 3,
      sold: 20,
      rejected: 2,
      createdLast7Days: 30,
    },
    reports: { open: 6, underReview: 2, handledLast7Days: 5 },
    messaging: { conversations: 70, messagesLast7Days: 400 },
    topCategories: [
      { id: 3, name: 'Electronics', liveListings: 25 },
      { id: 6, name: 'Furniture', liveListings: 8 },
    ],
    signupsByDay: days([0, 1, 0, 2, 3, 0, 1, 4, 2, 0, 1, 2, 5, 1]),
    listingsByDay: days([2, 3, 1, 0, 4, 6, 2, 3, 1, 2, 0, 5, 7, 3]),
    recentActivity: [
      {
        id: 12,
        actorId: 'a-1',
        actorEmail: 'boss@example.com',
        action: 'LISTING_REJECTED',
        targetType: 'LISTING',
        targetId: 'l-9',
        details: {},
        ipAddress: null,
        createdAt: '2026-11-30T08:30:00Z',
      },
    ],
    ...overrides,
  };
}
