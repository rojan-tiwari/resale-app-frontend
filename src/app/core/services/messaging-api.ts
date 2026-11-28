import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { Conversation, Message, MessageQuery, MessageRun, UnreadCounts } from '../models/messaging';
import { Page } from '../models/page';

/** The signed-in person's conversations with buyers and sellers. HTTP only: nothing is kept here. */
@Service()
export class MessagingApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/conversations`;

  /** The inbox: conversations as buyer and as seller, most recently active first. Only conversations somebody has written in. */
  list(page = 0, size = 20): Observable<Page<Conversation>> {
    return this.http.get<Page<Conversation>>(this.baseUrl, { params: { page, size } });
  }

  /** One conversation; 404 when there is none or the person is not one of its two people (the same answer for both). */
  get(id: string): Observable<Conversation> {
    return this.http.get<Conversation>(this.url(id));
  }

  /**
   * Opens the person's conversation about an ad, or returns the one they already have (asking twice is harmless).
   * 404 when the ad is not live, 422 when it is their own, 429 when they started too many new conversations today.
   */
  start(listingId: string): Observable<Conversation> {
    return this.http.post<Conversation>(this.baseUrl, { listingId });
  }

  /**
   * A run of messages, oldest first. With neither cursor the newest ones; `before` loads older ones, `after` what arrived since.
   * Reading does not mark anything as read.
   */
  messages(conversationId: string, query: MessageQuery = {}): Observable<MessageRun> {
    const params: Record<string, string | number> = {};
    if (query.before) {
      params['before'] = query.before;
    }
    if (query.after) {
      params['after'] = query.after;
    }
    if (query.size) {
      params['size'] = query.size;
    }
    return this.http.get<MessageRun>(`${this.url(conversationId)}/messages`, { params });
  }

  /**
   * Sends a message. 400 when it is empty, too long or has characters that cannot be sent, 409 for the same text twice in a row,
   * 422 when the other person's account is gone, 429 when too many were sent lately.
   */
  send(conversationId: string, body: string): Observable<Message> {
    return this.http.post<Message>(`${this.url(conversationId)}/messages`, { body });
  }

  /** What the person has not read, over all their conversations: the number on the Messages icon. Cheap, meant to be asked often. */
  unreadCount(): Observable<UnreadCounts> {
    return this.http.get<UnreadCounts>(`${this.baseUrl}/unread-count`);
  }

  /**
   * Marks what the other person sent in the conversation as read (what opening it means). Harmless to repeat. Answers with what is
   * still unread overall, so the badge can be updated without another request.
   */
  markRead(conversationId: string): Observable<UnreadCounts> {
    return this.http.patch<UnreadCounts>(`${this.url(conversationId)}/read`, null);
  }

  private url(conversationId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(conversationId)}`;
  }
}
