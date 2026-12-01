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

describe('AdminApi accounts', () => {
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

  it('lists accounts with only the filters that are set', () => {
    api.users({ query: 'sita', status: 'SUSPENDED', role: null }, 1, 10).subscribe();

    controller
      .expectOne('/api/v1/admin/users?query=sita&status=SUSPENDED&page=1&size=10')
      .flush({ content: [] });
  });

  it('suspends with the reason in the body', () => {
    api.suspendUser('u-1', 'Spam').subscribe();

    const request = controller.expectOne('/api/v1/admin/users/u-1/suspend');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Spam' });
    request.flush({});
  });

  it('reactivates with a POST and no body', () => {
    api.reactivateUser('u-1').subscribe();

    const request = controller.expectOne('/api/v1/admin/users/u-1/reactivate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({});
  });

  it('keeps an odd id out of the path', () => {
    api.reactivateUser('a/b').subscribe();

    controller.expectOne('/api/v1/admin/users/a%2Fb/reactivate').flush({});
  });

  it('resets two-step sign-in with a POST and no body, and keeps an odd id out of the path', () => {
    api.resetTwoStep('a/b').subscribe();

    const request = controller.expectOne('/api/v1/admin/users/a%2Fb/reset-two-step');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush({});
  });

  it('gives and takes the administrator role with a POST and no body', () => {
    api.grantAdmin('u-1').subscribe();
    const grant = controller.expectOne('/api/v1/admin/users/u-1/grant-admin');
    expect(grant.request.method).toBe('POST');
    expect(grant.request.body).toBeNull();
    grant.flush({});

    api.revokeAdmin('a/b').subscribe();
    const revoke = controller.expectOne('/api/v1/admin/users/a%2Fb/revoke-admin');
    expect(revoke.request.method).toBe('POST');
    expect(revoke.request.body).toBeNull();
    revoke.flush({});
  });
});

describe('AdminApi listings', () => {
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

  it('lists listings with only the filters that are set', () => {
    api.listings({ status: 'PENDING_REVIEW', query: '', sellerId: 'u-1' }, 0, 20).subscribe();

    controller
      .expectOne('/api/v1/admin/listings?status=PENDING_REVIEW&sellerId=u-1&page=0&size=20')
      .flush({ content: [] });
  });
});

describe('AdminApi reports', () => {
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

  it('lists the queue with only the filters that are set', () => {
    api.reports({ status: 'OPEN', reason: null, listingId: 'l-1' }, 0, 20).subscribe();

    controller
      .expectOne('/api/v1/admin/reports?status=OPEN&listingId=l-1&page=0&size=20')
      .flush({ content: [] });
  });

  it('decides on a report with a PATCH carrying the decision', () => {
    api
      .decideReport('r-1', { status: 'RESOLVED', note: 'Photos copied', removeListing: true })
      .subscribe();

    const request = controller.expectOne('/api/v1/admin/reports/r-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      status: 'RESOLVED',
      note: 'Photos copied',
      removeListing: true,
    });
    request.flush({});
  });
});

describe('AdminApi categories', () => {
  let api: AdminApi;
  let controller: HttpTestingController;
  const draft = {
    parentId: null,
    name: 'Toys',
    slug: null,
    icon: null,
    description: null,
    sortOrder: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AdminApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('reads the whole tree', () => {
    api.categories().subscribe();

    expect(controller.expectOne('/api/v1/admin/categories').request.method).toBe('GET');
  });

  it('creates with a POST of the draft', () => {
    api.createCategory(draft).subscribe();

    const request = controller.expectOne('/api/v1/admin/categories');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(draft);
    request.flush({});
  });

  it('edits with a PUT of the draft', () => {
    api.updateCategory(7, draft).subscribe();

    const request = controller.expectOne('/api/v1/admin/categories/7');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(draft);
    request.flush({});
  });

  it('hides and shows with a PATCH', () => {
    api.setCategoryActive(7, false).subscribe();

    const request = controller.expectOne('/api/v1/admin/categories/7/active');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ active: false });
    request.flush({});
  });
});
