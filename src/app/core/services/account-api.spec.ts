import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountApi } from './account-api';
import { SystemApi } from './system-api';

describe('AccountApi', () => {
  let api: AccountApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AccountApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('asks for the copy of the data as JSON, so that a failure is an ordinary problem document', () => {
    let data: unknown;
    api.exportData().subscribe((value) => (data = value));

    const request = controller.expectOne('/api/v1/users/me/export');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('json');
    request.flush({ account: { email: 'sita@example.com' } });

    expect(data).toEqual({ account: { email: 'sita@example.com' } });
  });

  it('deletes with a POST that carries the password and the code, exactly as typed', () => {
    api.deleteAccount({ currentPassword: ' pass word ', code: '123456' }).subscribe();

    const request = controller.expectOne('/api/v1/users/me/delete');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ currentPassword: ' pass word ', code: '123456' });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });
});

describe('SystemApi.legal', () => {
  it('reads who runs the site and which terms apply', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    let result: unknown;
    TestBed.inject(SystemApi)
      .legal()
      .subscribe((value) => (result = value));

    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/system/legal');
    expect(request.request.method).toBe('GET');
    request.flush({ operatorName: 'X', contactEmail: 'a@b.co', termsVersion: 'v1' });

    expect(result).toEqual({ operatorName: 'X', contactEmail: 'a@b.co', termsVersion: 'v1' });
  });
});
