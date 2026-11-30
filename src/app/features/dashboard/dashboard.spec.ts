import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { problemDetailInterceptor } from '../../core/interceptors/problem-detail.interceptor';
import { memberDashboard } from '../../testing/dashboard-fixtures';
import { words } from '../../testing/dom';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let fixture: ComponentFixture<Dashboard>;
  let controller: HttpTestingController;
  let root: HTMLElement;

  const text = words;
  const URL = '/api/v1/dashboard';
  const tile = (label: string) =>
    Array.from(root.querySelectorAll('app-stat-tile')).find((element) =>
      text(element).startsWith(label),
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthSession, useValue: { user: signal({ displayName: 'Sita Sharma' }) } },
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Dashboard);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function load(data = memberDashboard()): void {
    controller.expectOne(URL).flush(data);
    fixture.detectChanges();
  }

  it('greets the person by name and offers to post an ad, while the numbers load', () => {
    expect(text(root.querySelector('h1'))).toBe('Hello, Sita Sharma');
    expect(root.querySelector('a[href="/listings/new"]')?.textContent).toContain('Post an ad');
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
    controller.expectOne(URL).flush(memberDashboard());
  });

  it('shows how the ads are doing', () => {
    load();

    expect(text(tile('Live ads'))).toBe('Live ads 4 3 for sale, 1 reserved');
    expect(text(tile('Views of your ads'))).toBe('Views of your ads 250');
    expect(text(tile('Saved by other people'))).toBe(
      'Saved by other people 9 Times your live ads were saved',
    );
  });

  it('says what needs attention and leads to it', () => {
    load();

    const messages = tile('Unread messages');
    expect(text(messages)).toContain('5');
    expect(text(messages)).toContain('In 2 conversations');
    expect(messages?.querySelector('a')?.getAttribute('href')).toBe('/messages');
    expect(tile('Unread notifications')?.querySelector('a')?.getAttribute('href')).toBe(
      '/notifications',
    );
    expect(tile('Live ads')?.querySelector('a')?.getAttribute('href')).toBe('/listings/mine');
  });

  it('says there is nothing to answer when nothing is unread', () => {
    load(memberDashboard({ unreadMessages: 0, unreadConversations: 0 }));

    expect(text(tile('Unread messages'))).toContain('Nothing to answer');
    expect(tile('Unread messages')?.querySelector('.badge-danger')).toBeNull();
  });

  it('uses the singular for one conversation', () => {
    load(memberDashboard({ unreadMessages: 1, unreadConversations: 1 }));

    expect(text(tile('Unread messages'))).toContain('In 1 conversation');
  });

  it('lists the ads by status, in words, with how many of each', () => {
    load();

    const rows = Array.from(
      root.querySelectorAll('section[aria-labelledby="by-status-heading"] li'),
    ).map((row) => text(row));
    expect(rows).toEqual([
      'Live 3',
      'Reserved 1',
      'Under review 0',
      'Draft 1',
      'Rejected 0',
      'Sold 2',
      'Archived 4',
    ]);
    expect(text(root.querySelector('section[aria-labelledby="by-status-heading"] > p'))).toContain(
      '11 ads in all',
    );
    expect(text(root.querySelector('section[aria-labelledby="by-status-heading"] > p'))).toContain(
      'saved 6 ads',
    );
  });

  it('says what happened to rejected ads, and points at the page where they can be fixed', () => {
    load(memberDashboard({ listings: { ...memberDashboard().listings, rejected: 2 } }));

    const notice = root.querySelector('[role="status"]');
    expect(text(notice)).toContain('2 of your ads were rejected by a moderator.');
    expect(notice?.querySelector('a')?.getAttribute('href')).toBe('/listings/mine');
  });

  it('says it in the singular for one rejected ad', () => {
    load(memberDashboard({ listings: { ...memberDashboard().listings, rejected: 1 } }));
    expect(text(root.querySelector('[role="status"]'))).toContain('1 of your ads was rejected');
  });

  it('shows no notice when nothing was rejected', () => {
    load();

    expect(root.querySelector('[role="status"]')).toBeNull();
  });

  it('shows the newest ads as cards with their status, and without a heart (they are the ads of this person)', () => {
    load();

    const cards = root.querySelectorAll('app-listing-card');
    expect(cards).toHaveLength(1);
    expect(text(cards[0])).toContain('iPhone 13, 128 GB');
    expect(cards[0].querySelector('app-favorite-button')).toBeNull();
  });

  it('invites a person with no ads to post the first', () => {
    load(
      memberDashboard({
        recentListings: [],
        listings: {
          draft: 0,
          pendingReview: 0,
          active: 0,
          reserved: 0,
          sold: 0,
          rejected: 0,
          archived: 0,
          total: 0,
        },
      }),
    );

    expect(root.textContent).toContain('You have not posted an ad yet');
    expect(root.querySelector('a[href="/listings/new"]')).not.toBeNull();
    expect(text(root.querySelector('section[aria-labelledby="by-status-heading"] > p'))).toContain(
      '0 ads in all',
    );
  });

  it('shows the reason and a way to try again when it cannot be loaded', () => {
    controller
      .expectOne(URL)
      .flush(
        { title: 'x', status: 503, detail: 'The service is busy.' },
        { status: 503, statusText: 'x' },
      );
    fixture.detectChanges();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('The service is busy.');
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Try again'))
      ?.click();
    fixture.detectChanges();
    controller.expectOne(URL).flush(memberDashboard());
    fixture.detectChanges();

    expect(tile('Live ads')).toBeDefined();
  });
});
