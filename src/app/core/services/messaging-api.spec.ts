import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api-config';
import { Conversation } from '../models/messaging';
import { conversation } from '../../testing/messaging-fixtures';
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
});
