import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminApi, params } from './admin-api';

describe('AdminApi', () => {
  let api: AdminApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AdminApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  describe('the audit trail', () => {
    it('asks for a page with nothing else when no filter is set', () => {
      api.auditLogs().subscribe();

      const request = controller.expectOne('/api/v1/admin/audit-logs?page=0&size=20');
      expect(request.request.method).toBe('GET');
      request.flush({ content: [] });
    });

    it('sends only the filters that are set, together with the paging', () => {
      api
        .auditLogs(
          { action: 'USER_SUSPENDED', targetType: null, targetId: '', actorId: undefined },
          2,
          10,
        )
        .subscribe();

      controller
        .expectOne('/api/v1/admin/audit-logs?action=USER_SUSPENDED&page=2&size=10')
        .flush({ content: [] });
    });

    it('can narrow by the thing an action was done to', () => {
      api.auditLogs({ targetType: 'LISTING', targetId: 'l-1' }).subscribe();

      controller
        .expectOne('/api/v1/admin/audit-logs?targetType=LISTING&targetId=l-1&page=0&size=20')
        .flush({ content: [] });
    });
  });

  describe('params', () => {
    it('leaves out what is not set but keeps zero and false', () => {
      expect(params({ a: 'x', b: '', c: null, d: undefined, e: 0, f: false })).toEqual({
        a: 'x',
        e: 0,
        f: false,
      });
    });
  });
});
