import { ListingSummary } from './listing';

/** Which side of a conversation the signed-in person is on — mirrors the backend `ConversationRole`. */
export type ConversationRole = 'BUYER' | 'SELLER';

/** The person at the other end of a conversation: a name and nothing more — mirrors the backend `ParticipantResponse`. */
export interface Participant {
  readonly id: string;
  /** `null` when the account was suspended or deleted; show a neutral label then. */
  readonly displayName: string | null;
  /** `false` when the account was suspended or deleted: the conversation stays readable, but nothing can be sent. */
  readonly active: boolean;
}

/** The last message, shortened for a row of the inbox — mirrors the backend `MessagePreview`. */
export interface MessagePreview {
  /** At most 140 characters, line breaks already turned into spaces. */
  readonly text: string;
  /** The signed-in person wrote it. */
  readonly mine: boolean;
  /** ISO-8601 instant in UTC. */
  readonly sentAt: string;
}

/** A conversation about one ad, from the point of view of the signed-in person — mirrors the backend `ConversationResponse`. */
export interface Conversation {
  readonly id: string;
  readonly listingId: string;
  /** The ad is still for sale. `false` for a sold ad (its card is kept) and for one that was taken down (no card). */
  readonly listingAvailable: boolean;
  readonly listing: ListingSummary | null;
  readonly myRole: ConversationRole;
  readonly otherMember: Participant;
  /** `null` while nobody has written. */
  readonly lastMessage: MessagePreview | null;
  /** Messages the other person sent that the signed-in person has not read yet. */
  readonly unreadCount: number;
  /** ISO-8601 instants in UTC. */
  readonly lastMessageAt: string;
  readonly createdAt: string;
}

/** One message — mirrors the backend `MessageResponse`. */
export interface Message {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string;
  /** The signed-in person wrote it. */
  readonly mine: boolean;
  /** Plain text; line breaks are `\n`. Never markup: show it as text. */
  readonly body: string;
  /** ISO-8601 instants in UTC. */
  readonly createdAt: string;
  /** When the other person read it; `null` until they have. */
  readonly readAt: string | null;
}

/** A run of messages, oldest first — mirrors the backend `MessageListResponse`. */
export interface MessageRun {
  readonly content: readonly Message[];
  /** More messages exist beyond this run, in the direction asked for: older ones normally and for `before`, newer ones for `after`. */
  readonly hasMore: boolean;
}

/** Which messages to ask for: neither cursor means the newest ones. */
export interface MessageQuery {
  /** Only messages older than this one (load older messages). */
  readonly before?: string;
  /** Only messages newer than this one (what arrived since the last answer). */
  readonly after?: string;
  /** How many, 1 to 100 (the server's default is 30). */
  readonly size?: number;
}

/** What the signed-in person has not read yet, over all their conversations — mirrors the backend `UnreadCountsResponse`. */
export interface UnreadCounts {
  /** Messages the other people sent that the person has not read. */
  readonly unreadMessages: number;
  /** In how many conversations; the header shows this one. */
  readonly unreadConversations: number;
}
