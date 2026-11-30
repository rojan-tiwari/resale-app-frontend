import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { NotificationCount, NotificationItem } from '../models/notification';
import { Page } from '../models/page';

/** The signed-in person's notifications. HTTP only: nothing is kept here (see `NotificationStore` for the number on the bell). */
@Service()
export class NotificationApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${inject(API_BASE_URL)}/notifications`;

  /** Newest first. With `unreadOnly`, only what has not been read. */
  list(page = 0, size = 20, unreadOnly = false): Observable<Page<NotificationItem>> {
    const params: Record<string, string | number | boolean> = { page, size };
    if (unreadOnly) {
      params['unread'] = true;
    }
    return this.http.get<Page<NotificationItem>>(this.baseUrl, { params });
  }

  /** How many are unread: the number on the bell. Cheap, meant to be asked often. */
  unreadCount(): Observable<NotificationCount> {
    return this.http.get<NotificationCount>(`${this.baseUrl}/unread-count`);
  }

  /** Marks one as read. Harmless to repeat. 404 when it is not the person's. */
  markRead(id: string): Observable<NotificationItem> {
    return this.http.patch<NotificationItem>(
      `${this.baseUrl}/${encodeURIComponent(id)}/read`,
      null,
    );
  }

  /** Marks all as read and answers with what is still unread. */
  markAllRead(): Observable<NotificationCount> {
    return this.http.post<NotificationCount>(`${this.baseUrl}/read-all`, null);
  }

  /** Removes one. 404 when it is not the person's. */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
}
