import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminApi } from './admin-api';
import { DashboardApi } from './dashboard-api';

describe('the dashboards', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it("asks for the signed-in member's overview", () => {
    TestBed.inject(DashboardApi).mine().subscribe();

    const request = controller.expectOne('/api/v1/dashboard');
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it("asks for the administrator's overview", () => {
    TestBed.inject(AdminApi).dashboard().subscribe();

    const request = controller.expectOne('/api/v1/admin/dashboard');
    expect(request.request.method).toBe('GET');
    request.flush({});
  });
});
