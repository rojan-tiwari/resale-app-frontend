import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { adminDashboard, days } from '../../testing/dashboard-fixtures';
import { words } from '../../testing/dom';
import { AdminDashboardPage, dayPoints } from './admin-dashboard';

describe('AdminDashboardPage', () => {
  let fixture: ComponentFixture<AdminDashboardPage>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const text = words;
  const URL = '/api/v1/admin/dashboard';
  const tile = (label: string) =>
    Array.from(root.querySelectorAll('app-stat-tile')).find((element) =>
      text(element).startsWith(label),
    );
  const section = (heading: string) =>
    Array.from(root.querySelectorAll('section')).find(
      (element) => text(element.querySelector('h3')) === heading,
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminDashboardPage],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminDashboardPage);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(data = adminDashboard()): void {
    controller.expectOne(URL).flush(data);
    fixture.detectChanges();
  }

  it('shows placeholders while the figures load', () => {
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(URL).flush(adminDashboard());
  });

  it('leads with what waits for somebody, and leads to it', () => {
    load();

    const reports = tile('Reports waiting for a decision');
    expect(text(reports)).toContain('8');
    expect(text(reports)).toContain('6 new, 2 under review');
    expect(text(reports)).toContain('Needs attention');
    expect(reports?.querySelector('a')?.getAttribute('href')).toBe('/admin/reports');
    const waiting = tile('Ads waiting for review');
    expect(text(waiting)).toContain('3');
    expect(waiting?.querySelector('a')?.getAttribute('href')).toBe('/admin/listings');
  });

  it('asks for no attention when nothing waits', () => {
    load(
      adminDashboard({
        reports: { open: 0, underReview: 0, handledLast7Days: 5 },
        listings: { ...adminDashboard().listings, pendingReview: 0 },
      }),
    );

    expect(root.querySelector('.badge-danger')).toBeNull();
  });

  it('counts the accounts, the ads and the activity', () => {
    load();

    expect(text(tile('All accounts'))).toBe('All accounts 95');
    expect(text(tile('Suspended'))).toBe('Suspended 4');
    expect(text(tile('Administrators'))).toBe('Administrators 2');
    expect(text(tile('Joined in the last 7 days'))).toBe('Joined in the last 7 days 12');
    expect(text(tile('All ads'))).toBe('All ads 80');
    expect(text(tile('Live'))).toBe('Live 45');
    expect(text(tile('Posted in the last 7 days'))).toBe('Posted in the last 7 days 30');
    expect(text(tile('Conversations'))).toBe('Conversations 70');
    expect(text(tile('Messages in the last 7 days'))).toBe('Messages in the last 7 days 400');
    expect(text(tile('Reports handled in the last 7 days'))).toBe(
      'Reports handled in the last 7 days 5',
    );
  });

  it('says when the figures were counted, and counts again on request without showing placeholders', () => {
    load();

    expect(text(root.querySelector('time'))).toContain('2026');
    expect(root.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-30T09:00:00Z');
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Count again'))
      ?.click();
    fixture.detectChanges();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull();
    expect(tile('All accounts')).toBeDefined();
    controller
      .expectOne(URL)
      .flush(adminDashboard({ users: { ...adminDashboard().users, total: 96 } }));
    fixture.detectChanges();

    expect(text(tile('All accounts'))).toBe('All accounts 96');
  });

  it('draws the last fourteen days of accounts and of ads as two charts, each with its own name', () => {
    load();

    const charts = Array.from(root.querySelectorAll('app-column-chart'));
    expect(charts.map((chart) => text(chart.querySelector('figcaption')))).toEqual([
      'New accounts per day 22 new accounts in all',
      'New ads per day 39 new ads in all',
    ]);
    expect(charts[0].querySelectorAll('[role="listitem"]')).toHaveLength(14);
  });

  it('ranks the categories with the most live ads', () => {
    load();

    const rows = Array.from(
      section('Categories with the most live ads')?.querySelectorAll('li') ?? [],
    ).map((row) => text(row));
    expect(rows).toEqual(['Electronics 25', 'Furniture 8']);
  });

  it('says so when there is no ad to rank', () => {
    load(adminDashboard({ topCategories: [] }));

    expect(text(section('Categories with the most live ads'))).toContain(
      'There are no live ads yet.',
    );
  });

  it('lists the latest actions, with who did them, and links to the whole trail', () => {
    load();

    const latest = section('Latest actions');
    expect(text(latest?.querySelector('li'))).toContain('Listing rejected');
    expect(text(latest?.querySelector('li'))).toContain('boss@example.com');
    expect(latest?.querySelector('a')?.getAttribute('href')).toBe('/admin/audit-log');
  });

  it('says so when nothing has been done yet', () => {
    load(adminDashboard({ recentActivity: [] }));

    expect(text(section('Latest actions'))).toContain(
      'No administrative action has been taken yet.',
    );
  });

  it('shows the reason and a way to try again when the figures cannot be loaded', () => {
    controller
      .expectOne(URL)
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
    controller.expectOne(URL).flush(adminDashboard());
    fixture.detectChanges();

    expect(tile('All accounts')).toBeDefined();
  });
});

describe('dayPoints', () => {
  it('turns Nepal dates into columns that read as dates, and keeps each on its own day', () => {
    const points = dayPoints([
      { date: '2026-11-29', count: 2 },
      { date: '2026-11-30', count: 0 },
      { date: '2026-12-01', count: 5 },
    ]);

    expect(points.map((point) => point.label)).toEqual(['29 Nov', '30 Nov', '1 Dec']);
    expect(points.map((point) => point.axisLabel)).toEqual(['29', '30', '1']);
    expect(points.map((point) => point.value)).toEqual([2, 0, 5]);
  });

  it('writes the month under the first column and under the first of a month, and nowhere else', () => {
    const points = dayPoints(days([1, 1, 1, 1], '2026-12-02')); // 29 Nov, 30 Nov, 1 Dec, 2 Dec

    expect(points.map((point) => point.axisNote)).toEqual(['Nov', undefined, 'Dec', undefined]);
  });

  it('gives nothing for no days', () => {
    expect(dayPoints([])).toEqual([]);
  });
});
