import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ReportApi } from './report-api';

describe('ReportApi', () => {
  let api: ReportApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ReportApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('files a report with the listing, the reason and the explanation', () => {
    let result: unknown;
    api
      .file({ listingId: 'l-1', reason: 'SCAM_FRAUD', description: 'Wants money first' })
      .subscribe((report) => (result = report));

    const request = controller.expectOne('/api/v1/reports');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      listingId: 'l-1',
      reason: 'SCAM_FRAUD',
      description: 'Wants money first',
    });
    request.flush({ id: 'r-1', status: 'OPEN' });
    expect(result).toEqual({ id: 'r-1', status: 'OPEN' });
  });
});
