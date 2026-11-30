import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { AuditLogEntry } from '../../core/models/admin';
import { pageOf } from '../../testing/listing-fixtures';
import { AuditLog, detailRows } from './audit-log';

const entry = (overrides: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
  id: 1,
  actorId: 'a-1',
  actorEmail: 'boss@example.com',
  action: 'USER_SUSPENDED',
  targetType: 'USER',
  targetId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  details: { reason: 'Repeated scam listings', sessionsEnded: 2 },
  ipAddress: '203.0.113.9',
  createdAt: '2026-11-30T09:15:00Z',
  ...overrides,
});

describe('AuditLog', () => {
  let fixture: ComponentFixture<AuditLog>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const url = (query = '', page = 0) =>
    `/api/v1/admin/audit-logs?${query}${query ? '&' : ''}page=${page}&size=20`;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = () => Array.from(root.querySelectorAll('ul > li'));
  const select = (id: string) => root.querySelector<HTMLSelectElement>(`#${id}`)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuditLog],
      providers: [
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuditLog);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(entries: AuditLogEntry[] = [entry()]): void {
    controller.expectOne(url()).flush(pageOf(entries));
    fixture.detectChanges();
  }

  it('shows placeholders while the trail loads', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(url()).flush(pageOf([]));
  });

  it('says so when nothing has been recorded', () => {
    load([]);

    expect(root.textContent).toContain('No administrative action has been taken yet.');
  });

  it('shows what was done, by whom, to what and when', () => {
    load();

    const [row] = rows();
    expect(text(row.querySelector('h3'))).toBe('Account suspended');
    expect(text(row)).toContain('By boss@example.com on account');
    expect(text(row.querySelector('code'))).toBe('7c9e6679-7425-40de-944b-e07fc1f90ae7');
    expect(row.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-30T09:15:00Z');
    expect(text(row.querySelector('time'))).toContain('2026');
    expect(text(row)).toContain('From 203.0.113.9');
  });

  it('keeps the facts of an action behind "Details"', () => {
    load();

    const details = rows()[0].querySelector('details');
    expect(text(details?.querySelector('summary'))).toBe('Details');
    expect(Array.from(details?.querySelectorAll('dt') ?? []).map((term) => text(term))).toEqual([
      'Reason',
      'Sessions ended',
    ]);
    expect(Array.from(details?.querySelectorAll('dd') ?? []).map((value) => text(value))).toEqual([
      'Repeated scam listings',
      '2',
    ]);
  });

  it('names the system when no person acted, and leaves out a target that has no id', () => {
    load([
      entry({
        actorEmail: null,
        actorId: null,
        targetId: null,
        details: {},
        ipAddress: null,
        action: 'ADMIN_BOOTSTRAPPED',
      }),
    ]);

    const [row] = rows();
    expect(text(row)).toContain('By the system');
    expect(row.querySelector('code')).toBeNull();
    expect(row.querySelector('details')).toBeNull();
    expect(text(row)).not.toContain('From');
  });

  it('asks for what the filters say, from the first page, and says when nothing matches', () => {
    load();

    select('audit-action').value = 'LISTING_REJECTED';
    select('audit-action').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('action=LISTING_REJECTED')).flush(pageOf([]));
    fixture.detectChanges();

    expect(root.textContent).toContain('No entry matches these filters.');

    select('audit-target').value = 'LISTING';
    select('audit-target').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('action=LISTING_REJECTED&targetType=LISTING')).flush(pageOf([]));
  });

  it('goes back to everything when a filter is cleared', () => {
    load();
    select('audit-target').value = 'REPORT';
    select('audit-target').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    controller.expectOne(url('targetType=REPORT')).flush(pageOf([]));

    select('audit-target').value = '';
    select('audit-target').dispatchEvent(new Event('change'));
    fixture.detectChanges();

    controller.expectOne(url()).flush(pageOf([entry()]));
  });

  it('offers a name for every select and every option', () => {
    load();

    expect(root.querySelector('label[for="audit-action"]')?.textContent?.trim()).toBe('Action');
    expect(root.querySelector('label[for="audit-target"]')?.textContent?.trim()).toBe('Done to');
    expect(select('audit-action').options[0].textContent?.trim()).toBe('All actions');
    expect(select('audit-action').options.length).toBeGreaterThan(10);
  });

  it('shows the reason and a way to try again when the trail cannot be loaded', () => {
    controller
      .expectOne(url())
      .flush(
        { title: 'x', status: 403, detail: 'Access is denied.' },
        { status: 403, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Access is denied.');
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Try again'))
      ?.click();
    fixture.detectChanges();
    controller.expectOne(url()).flush(pageOf([entry()]));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
  });

  it('pages through a long trail', () => {
    controller.expectOne(url()).flush({ ...pageOf([entry()]), totalPages: 3, totalElements: 41 });
    fixture.detectChanges();

    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Next'))
      ?.click();
    fixture.detectChanges();

    controller
      .expectOne(url('', 1))
      .flush({ ...pageOf([entry({ id: 2 })]), page: 1, totalPages: 3 });
  });
});

describe('detailRows', () => {
  it('turns names into words and every value into text', () => {
    expect(
      detailRows({
        listingRemoved: true,
        sessionsEnded: 0,
        note: 'Spam',
        list: [1, 2],
        nested: { a: 1 },
      }),
    ).toEqual([
      { label: 'Listing removed', value: 'true' },
      { label: 'Sessions ended', value: '0' },
      { label: 'Note', value: 'Spam' },
      { label: 'List', value: '[1,2]' },
      { label: 'Nested', value: '{"a":1}' },
    ]);
  });

  it('leaves out what has no value', () => {
    expect(detailRows({ a: null, b: undefined, c: '', d: 'x' })).toEqual([
      { label: 'D', value: 'x' },
    ]);
  });
});
