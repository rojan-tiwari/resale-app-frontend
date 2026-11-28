import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { Conversation } from '../models/messaging';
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
    return this.http.get<Conversation>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /**
   * Opens the person's conversation about an ad, or returns the one they already have (asking twice is harmless).
   * 404 when the ad is not live, 422 when it is their own, 429 when they started too many new conversations today.
   */
  start(listingId: string): Observable<Conversation> {
    return this.http.post<Conversation>(this.baseUrl, { listingId });
  }
}
