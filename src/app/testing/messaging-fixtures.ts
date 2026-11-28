import { Conversation, Message } from '../core/models/messaging';
import { LISTING_ID, SELLER_ID, summary } from './listing-fixtures';

/** Ready-made API answers for the messaging specs: one place to keep them in step with the backend DTOs. */

export const CONVERSATION_ID = '5b0c7d1e-2a4f-4c8e-9d63-1f7a2b9c4e10';

export function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: CONVERSATION_ID,
    listingId: LISTING_ID,
    listingAvailable: true,
    listing: summary({ id: LISTING_ID, title: 'iPhone 13, 128 GB' }),
    myRole: 'BUYER',
    otherMember: { id: SELLER_ID, displayName: 'Sita Sharma', active: true },
    lastMessage: { text: 'Yes, come and see it.', mine: false, sentAt: '2026-11-21T09:30:00Z' },
    unreadCount: 0,
    lastMessageAt: '2026-11-21T09:30:00Z',
    createdAt: '2026-11-20T10:00:00Z',
    ...overrides,
  };
}

export function message(overrides: Partial<Message> = {}): Message {
  return {
    id: 'm-1',
    conversationId: CONVERSATION_ID,
    senderId: SELLER_ID,
    mine: false,
    body: 'Yes, come and see it.',
    createdAt: '2026-11-21T09:30:00Z',
    readAt: null,
    ...overrides,
  };
}
