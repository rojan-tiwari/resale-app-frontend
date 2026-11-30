import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotificationItem } from '../models/notification';
import { NotificationApi } from './notification-api';

const item: NotificationItem = {
  id: 'n-1',
  type: 'LISTING_APPROVED',
  title: 'Your ad was approved',
  body: '"iPhone" is now live.',
  referenceType: 'LISTING',
  referenceId: 'l-1',
  read: false,
  readAt: null,
  createdAt: '2026-11-30T09:00:00Z',
};

describe('NotificationApi', () => {
  let api: NotificationApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(NotificationApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lists a page, newest first, with the paging asked for', () => {
    let result: unknown;
    api.list(2, 10).subscribe((page) => (result = page));

    const request = controller.expectOne('/api/v1/notifications?page=2&size=10');
    expect(request.request.method).toBe('GET');
    request.flush({ content: [item] });
    expect(result).toEqual({ content: [item] });
  });

  it('asks for the unread ones only when told to', () => {
    api.list(0, 20, true).subscribe();

    controller.expectOne('/api/v1/notifications?page=0&size=20&unread=true').flush({ content: [] });
  });

  it('asks for the number on the bell', () => {
    let unread = -1;
    api.unreadCount().subscribe((answer) => (unread = answer.unread));

    controller.expectOne('/api/v1/notifications/unread-count').flush({ unread: 3 });
    expect(unread).toBe(3);
  });

  it('marks one as read with a PATCH and no body', () => {
    api.markRead('n-1').subscribe();

    const request = controller.expectOne('/api/v1/notifications/n-1/read');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toBeNull();
    request.flush({ ...item, read: true });
  });

  it('marks everything as read with a POST', () => {
    api.markAllRead().subscribe();

    const request = controller.expectOne('/api/v1/notifications/read-all');
    expect(request.request.method).toBe('POST');
    request.flush({ unread: 0 });
  });

  it('deletes one', () => {
    api.delete('n-1').subscribe();

    const request = controller.expectOne('/api/v1/notifications/n-1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
  });

  it('puts nothing but the id into the address, so an odd id cannot change the path', () => {
    api.markRead('../x?y=1').subscribe();

    controller.expectOne('/api/v1/notifications/..%2Fx%3Fy%3D1/read').flush(item);
  });
});
