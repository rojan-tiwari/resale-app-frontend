import { AuditLogEntry } from './admin';
import { ListingSummary } from './listing';

/** How many listings a member has in each status — mirrors the backend `MemberDashboardResponse.ListingCounts`. */
export interface ListingCounts {
  readonly draft: number;
  readonly pendingReview: number;
  readonly active: number;
  readonly reserved: number;
  readonly sold: number;
  readonly rejected: number;
  readonly archived: number;
  readonly total: number;
}

/** The signed-in member's overview — mirrors the backend `MemberDashboardResponse`. */
export interface MemberDashboard {
  readonly listings: ListingCounts;
  /** Views of the member's listings, archived ones left out. */
  readonly totalViews: number;
  /** Times other members have saved the member's live listings. */
  readonly favouritesReceived: number;
  /** Listings the member has saved. */
  readonly savedByMe: number;
  readonly unreadMessages: number;
  readonly unreadConversations: number;
  readonly unreadNotifications: number;
  /** The member's newest listings, archived ones left out. */
  readonly recentListings: readonly ListingSummary[];
}

/** One day of a chart: a Nepal calendar day (`2026-11-30`) and how many happened on it. */
export interface DailyCount {
  readonly date: string;
  readonly count: number;
}

export interface CategoryCount {
  readonly id: number;
  readonly name: string;
  readonly liveListings: number;
}

/** The administrator's overview of the marketplace — mirrors the backend `AdminDashboardResponse`. */
export interface AdminDashboard {
  /** When these figures were counted (ISO-8601, UTC); the server reuses them for a short while. */
  readonly generatedAt: string;
  readonly users: {
    readonly total: number;
    readonly active: number;
    readonly suspended: number;
    readonly administrators: number;
    readonly joinedLast7Days: number;
  };
  readonly listings: {
    readonly total: number;
    readonly live: number;
    readonly pendingReview: number;
    readonly sold: number;
    readonly rejected: number;
    readonly createdLast7Days: number;
  };
  readonly reports: {
    readonly open: number;
    readonly underReview: number;
    readonly handledLast7Days: number;
  };
  readonly messaging: {
    readonly conversations: number;
    readonly messagesLast7Days: number;
  };
  /** The categories with the most live listings, most first. */
  readonly topCategories: readonly CategoryCount[];
  /** The last 14 Nepal days, oldest first. */
  readonly signupsByDay: readonly DailyCount[];
  readonly listingsByDay: readonly DailyCount[];
  /** The latest administrative actions, newest first. */
  readonly recentActivity: readonly AuditLogEntry[];
}
