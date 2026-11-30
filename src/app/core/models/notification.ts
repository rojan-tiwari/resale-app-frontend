/** What a notification is about — mirrors the backend `NotificationType`. */
export type NotificationType =
  | 'NEW_MESSAGE'
  | 'LISTING_APPROVED'
  | 'LISTING_REJECTED'
  | 'LISTING_TAKEN_DOWN'
  | 'REPORT_RESOLVED'
  | 'REPORT_DISMISSED';

/** The kind of thing a notification points at — mirrors the backend `NotificationReference`. */
export type NotificationReference = 'LISTING' | 'CONVERSATION' | 'REPORT';

/**
 * One entry of the signed-in person's notification list — mirrors the backend `NotificationResponse`. (Not called `Notification`: that name
 * belongs to the browser's own notification API.)
 */
export interface NotificationItem {
  readonly id: string;
  readonly type: NotificationType;
  readonly title: string;
  readonly body: string | null;
  readonly referenceType: NotificationReference | null;
  readonly referenceId: string | null;
  /** The person has opened or marked it. */
  readonly read: boolean;
  /** ISO-8601 instants in UTC. */
  readonly readAt: string | null;
  readonly createdAt: string;
}

/** The number on the bell — mirrors the backend `NotificationCountResponse`. */
export interface NotificationCount {
  readonly unread: number;
}

/**
 * Where a notification leads, as router commands, or null when there is nowhere to go (a report's outcome is the whole message). A listing
 * is the person's own ad, which they may open in any status; a conversation is their chat.
 */
export function notificationLink(item: NotificationItem): readonly string[] | null {
  if (item.referenceId === null) {
    return null;
  }
  switch (item.referenceType) {
    case 'LISTING':
      return ['/listings', item.referenceId];
    case 'CONVERSATION':
      return ['/messages', item.referenceId];
    default:
      return null;
  }
}
