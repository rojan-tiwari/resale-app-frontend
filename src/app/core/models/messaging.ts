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
