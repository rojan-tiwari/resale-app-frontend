import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api-config';
import { Conversation, Message, UnreadCounts } from '../models/messaging';
import { conversation, message } from '../../testing/messaging-fixtures';
import { pageOf } from '../../testing/listing-fixtures';
import { MessagingApi } from './messaging-api';

describe('MessagingApi', () => {
  let controller: HttpTestingController;
  let api: MessagingApi;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/test/api' },
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    api = TestBed.inject(MessagingApi);
  });

  afterEach(() => controller.verify());

  it('asks for the inbox a page at a time, twenty by default', () => {
    api.list().subscribe();
    api.list(2, 5).subscribe();

    const first = controller.expectOne('/test/api/conversations?page=0&size=20');
    expect(first.request.method).toBe('GET');
    first.flush(pageOf([]));
    controller.expectOne('/test/api/conversations?page=2&size=5').flush(pageOf([]));
  });

  it('opens one conversation by its id, encoded', () => {
    let result: Conversation | undefined;

    api.get('a/b').subscribe((value) => (result = value));
    const request = controller.expectOne('/test/api/conversations/a%2Fb');
    expect(request.request.method).toBe('GET');
    request.flush(conversation());

    expect(result?.otherMember.displayName).toBe('Sita Sharma');
  });

  it('starts a conversation by posting the ad it is about', () => {
    let result: Conversation | undefined;

    api.start('listing-1').subscribe((value) => (result = value));
    const request = controller.expectOne('/test/api/conversations');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ listingId: 'listing-1' });
    request.flush(conversation(), { status: 201, statusText: 'Created' });

    expect(result?.id).toBe(conversation().id);
  });

  it('reads the newest messages when no cursor is given', () => {
    api.messages('c-1').subscribe();

    const request = controller.expectOne('/test/api/conversations/c-1/messages');
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], hasMore: false });
  });

  it('asks for older messages before a message, and for newer ones after a message', () => {
    api.messages('c-1', { before: 'm-5', size: 10 }).subscribe();
    api.messages('c-1', { after: 'm-9' }).subscribe();

    controller
      .expectOne('/test/api/conversations/c-1/messages?before=m-5&size=10')
      .flush({ content: [], hasMore: true });
    controller
      .expectOne('/test/api/conversations/c-1/messages?after=m-9')
      .flush({ content: [], hasMore: false });
  });

  it('sends a message by posting its text', () => {
    let result: Message | undefined;

    api.send('c-1', 'Is it available?').subscribe((value) => (result = value));
    const request = controller.expectOne('/test/api/conversations/c-1/messages');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ body: 'Is it available?' });
    request.flush(message({ mine: true }), { status: 201, statusText: 'Created' });

    expect(result?.mine).toBe(true);
  });

  it('asks what is unread overall', () => {
    let result: UnreadCounts | undefined;

    api.unreadCount().subscribe((value) => (result = value));
    const request = controller.expectOne('/test/api/conversations/unread-count');
    expect(request.request.method).toBe('GET');
    request.flush({ unreadMessages: 4, unreadConversations: 2 });

    expect(result).toEqual({ unreadMessages: 4, unreadConversations: 2 });
  });

  it('marks a conversation as read with a PATCH and gets the new totals back', () => {
    let result: UnreadCounts | undefined;

    api.markRead('c/1').subscribe((value) => (result = value));
    const request = controller.expectOne('/test/api/conversations/c%2F1/read');
    expect(request.request.method).toBe('PATCH');
    request.flush({ unreadMessages: 1, unreadConversations: 1 });

    expect(result?.unreadConversations).toBe(1);
  });
});
