import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { Header } from './header';

const sita = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  email: 'sita.sharma@example.com',
  displayName: 'Sita Sharma',
  phone: null,
  showPhone: false,
  bio: null,
  provinceId: null,
  districtId: null,
  municipalityId: null,
  createdAt: '2026-10-20T08:15:00Z',
  roles: ['ROLE_USER'],
};

describe('Header account area', () => {
  let fixture: ComponentFixture<Header>;
  let controller: HttpTestingController;
  let session: AuthSession;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthSession);
    fixture = TestBed.createComponent(Header);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    // The category strip asks for the categories as soon as the header exists.
    controller.expectOne('/api/v1/categories').flush([]);
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  const link = (href: string) => root.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);

  it('has a Messages link for everyone; visitors are asked to sign in by the page itself', () => {
    expect(link('/messages')?.getAttribute('aria-label')).toBe('Messages');
    expect(link('/messages')?.querySelector('.badge-counter')).toBeNull();
  });

  describe('the number beside the Messages icon', () => {
    const badge = () => link('/messages')?.querySelector('.badge-counter');

    it('shows how many conversations have something unread, and says so to a screen reader', () => {
      startSignedIn(3);

      expect(badge()?.textContent?.trim()).toBe('3');
      expect(badge()?.getAttribute('aria-hidden')).toBe('true');
      expect(link('/messages')?.getAttribute('aria-label')).toBe(
        'Messages, 3 conversations with unread messages',
      );
    });

    it('says "conversation" in the singular', () => {
      startSignedIn(1);

      expect(link('/messages')?.getAttribute('aria-label')).toBe(
        'Messages, 1 conversation with unread messages',
      );
    });

    it('shows nothing when everything is read', () => {
      startSignedIn(0);

      expect(badge()).toBeNull();
      expect(link('/messages')?.getAttribute('aria-label')).toBe('Messages');
    });

    it('never shows more than 99+', () => {
      startSignedIn(250);

      expect(badge()?.textContent?.trim()).toBe('99+');
    });
  });
  const trigger = () =>
    root.querySelector<HTMLButtonElement>('app-user-menu button[aria-controls]');
  const panel = () => root.querySelector('#user-menu-panel');

  function startAnonymous(): void {
    session.restore();
    controller
      .expectOne('/api/v1/auth/refresh')
      .flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
  }

  function startSignedIn(unreadConversations = 0, unreadNotifications = 0): void {
    session.restore();
    controller
      .expectOne('/api/v1/auth/refresh')
      .flush({ accessToken: 'access-1', tokenType: 'Bearer', expiresIn: 900, user: sita });
    fixture.detectChanges();
    answerFavoriteIds();
    answerUnreadCount(unreadConversations);
    answerNotificationCount(unreadNotifications);
  }

  /** A signed-in session also asks how many notifications are unread (the number beside the bell). */
  function answerNotificationCount(unread = 0): void {
    controller.expectOne('/api/v1/notifications/unread-count').flush({ unread });
    fixture.detectChanges();
  }

  /** A signed-in session also asks how many conversations have something unread (the number beside the Messages icon). */
  function answerUnreadCount(unreadConversations = 0, unreadMessages = unreadConversations): void {
    controller
      .expectOne('/api/v1/conversations/unread-count')
      .flush({ unreadMessages, unreadConversations });
    fixture.detectChanges();
  }

  /** A signed-in session makes the favourites store load the ids of the saved ads (for the hearts and the number beside the heart icon). */
  function answerFavoriteIds(ids: string[] = []): void {
    controller.expectOne('/api/v1/favorites/ids').flush(ids);
    fixture.detectChanges();
  }

  it('shows a neutral placeholder, and neither sign-in nor account links, until the session is known', () => {
    expect(link('/auth/login')).toBeNull();
    expect(link('/auth/register')).toBeNull();
    expect(trigger()).toBeNull();
    expect(root.querySelector('.skeleton')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('offers "Sign in" and "Create account" to a visitor', () => {
    startAnonymous();

    expect(link('/auth/login')?.textContent).toContain('Sign in');
    expect(link('/auth/register')?.textContent).toContain('Create account');
    expect(trigger()).toBeNull();
    expect(root.querySelector('.skeleton')).toBeNull();
  });

  it('invites everybody to post an ad: a visitor is sent to sign in by the page guard, and brought back', () => {
    startAnonymous();
    expect(link('/listings/new')?.textContent).toContain('Post an ad');
    expect(link('/listings/new')?.className).toContain('btn-primary');

    TestBed.inject(AuthSession).updateUser(sita);
    fixture.detectChanges();
    expect(link('/listings/new')?.textContent).toContain('Post an ad');
  });

  it('shows the user menu instead of the sign-in links to a signed-in person', () => {
    startSignedIn();

    expect(link('/auth/login')).toBeNull();
    expect(link('/auth/register')).toBeNull();
    expect(trigger()?.textContent).toContain('Sita Sharma');
    expect(trigger()?.textContent).toContain('S');
  });

  describe('the bell', () => {
    const bell = () => link('/notifications');
    const badge = () => bell()?.querySelector('.badge-counter');

    it('is not shown to a visitor: there is nothing to be notified about without an account', () => {
      startAnonymous();

      expect(bell()).toBeNull();
    });

    it('is shown to a signed-in person, with no number when everything is read', () => {
      startSignedIn(0, 0);

      expect(bell()?.getAttribute('aria-label')).toBe('Notifications');
      expect(badge()).toBeNull();
    });

    it('shows how many notifications are unread, and says so to a screen reader', () => {
      startSignedIn(0, 4);

      expect(badge()?.textContent?.trim()).toBe('4');
      expect(badge()?.getAttribute('aria-hidden')).toBe('true');
      expect(bell()?.getAttribute('aria-label')).toBe('Notifications, 4 unread');
    });

    it('never shows more than 99+', () => {
      startSignedIn(0, 1200);

      expect(badge()?.textContent?.trim()).toBe('99+');
    });
  });

  describe('user menu', () => {
    beforeEach(() => startSignedIn());

    it('starts closed and announces that state', () => {
      expect(trigger()?.getAttribute('aria-expanded')).toBe('false');
      expect(panel()).toBeNull();
    });

    it('opens on click and shows the name, the email and "Sign out"', () => {
      trigger()?.click();
      fixture.detectChanges();

      expect(trigger()?.getAttribute('aria-expanded')).toBe('true');
      expect(panel()?.textContent).toContain('Sita Sharma');
      expect(panel()?.textContent).toContain('sita.sharma@example.com');
      expect(panel()?.querySelector('button')?.textContent).toContain('Sign out');
    });

    it('links to "My ads" and closes the menu when the link is used', () => {
      const navigateByUrl = vi
        .spyOn(TestBed.inject(Router), 'navigateByUrl')
        .mockResolvedValue(true);
      trigger()?.click();
      fixture.detectChanges();
      const ads = panel()?.querySelector<HTMLAnchorElement>('a[href="/listings/mine"]');

      expect(ads?.textContent).toContain('My ads');
      ads?.click();
      fixture.detectChanges();

      expect(navigateByUrl).toHaveBeenCalledTimes(1);
      expect(panel()).toBeNull();
    });

    it('links to the dashboard and closes the menu when the link is used', () => {
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      trigger()?.click();
      fixture.detectChanges();
      const dashboard = panel()?.querySelector<HTMLAnchorElement>('a[href="/dashboard"]');

      expect(dashboard?.textContent).toContain('Dashboard');
      dashboard?.click();
      fixture.detectChanges();

      expect(panel()).toBeNull();
    });

    it('has no administration link for an ordinary member', () => {
      trigger()?.click();
      fixture.detectChanges();

      expect(panel()?.querySelector('a[href="/admin"]')).toBeNull();
    });

    it('offers administrators a link to the administration area', () => {
      TestBed.inject(AuthSession).updateUser({ ...sita, roles: ['ROLE_ADMIN', 'ROLE_USER'] });
      fixture.detectChanges();
      trigger()?.click();
      fixture.detectChanges();

      expect(panel()?.querySelector('a[href="/admin"]')?.textContent).toContain('Administration');
    });

    it('links to the profile page and closes the menu when the link is used', () => {
      // This spec has no routes; only the request to navigate matters here.
      const navigateByUrl = vi
        .spyOn(TestBed.inject(Router), 'navigateByUrl')
        .mockResolvedValue(true);
      trigger()?.click();
      fixture.detectChanges();
      const profile = panel()?.querySelector<HTMLAnchorElement>('a[href="/profile"]');

      expect(profile?.textContent).toContain('Your profile');
      profile?.click();
      fixture.detectChanges();

      expect(navigateByUrl).toHaveBeenCalledTimes(1);
      expect(panel()).toBeNull();
    });

    it('closes on a second click of the button', () => {
      trigger()?.click();
      fixture.detectChanges();
      trigger()?.click();
      fixture.detectChanges();

      expect(panel()).toBeNull();
    });

    it('closes on Escape and returns focus to the button', () => {
      trigger()?.click();
      fixture.detectChanges();
      (panel()?.querySelector('button') as HTMLElement).focus();

      (panel() as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();

      expect(panel()).toBeNull();
      expect(document.activeElement).toBe(trigger());
    });

    it('closes on Escape even when the browser did not focus the clicked button (Safari)', () => {
      trigger()?.click();
      fixture.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur();

      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(panel()).toBeNull();
    });

    it('closes when the person clicks elsewhere on the page', () => {
      trigger()?.click();
      fixture.detectChanges();

      document.body.click();
      fixture.detectChanges();

      expect(panel()).toBeNull();
    });

    it('closes when keyboard focus moves out of the menu', () => {
      trigger()?.click();
      fixture.detectChanges();
      const outside = document.createElement('button');
      document.body.appendChild(outside);

      trigger()?.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }),
      );
      fixture.detectChanges();
      outside.remove();

      expect(panel()).toBeNull();
    });

    it('stays open while focus moves within the menu', () => {
      trigger()?.click();
      fixture.detectChanges();

      trigger()?.dispatchEvent(
        new FocusEvent('focusout', {
          bubbles: true,
          relatedTarget: panel()?.querySelector('button'),
        }),
      );
      fixture.detectChanges();

      expect(panel()).not.toBeNull();
    });

    function openMenu(): HTMLButtonElement[] {
      trigger()?.click();
      fixture.detectChanges();
      return Array.from(panel()?.querySelectorAll('button') ?? []);
    }

    it('offers "Sign out of all devices" with an explanation, next to "Sign out"', () => {
      const [signOut, signOutAll] = openMenu();

      expect(signOut.textContent).toContain('Sign out');
      expect(signOutAll.textContent).toContain('Sign out of all devices');
      const hint = panel()?.querySelector(`#${signOutAll.getAttribute('aria-describedby')}`);
      expect(hint?.textContent).toContain('every phone and computer');
    });

    it('signs out of all devices, then goes home and shows the sign-in links', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const [, signOutAll] = openMenu();

      signOutAll.click();
      fixture.detectChanges();
      expect(signOutAll.disabled).toBe(true);
      expect(signOutAll.textContent).toContain('Signing out');
      expect(session.isAuthenticated()).toBe(true);

      const request = controller.expectOne('/api/v1/auth/logout-all');
      expect(request.request.method).toBe('POST');
      request.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(session.isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith('/');
      expect(trigger()).toBeNull();
      expect(link('/auth/login')).not.toBeNull();
    });

    it('ignores a second click while the request is running', () => {
      const [, signOutAll] = openMenu();

      signOutAll.click();
      signOutAll.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();

      controller
        .expectOne('/api/v1/auth/logout-all')
        .flush(null, { status: 204, statusText: 'No Content' });
    });

    it('stays signed in and says so when "Sign out of all devices" fails', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const [, signOutAll] = openMenu();

      signOutAll.click();
      controller
        .expectOne('/api/v1/auth/logout-all')
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
      fixture.detectChanges();

      expect(panel()?.querySelector('[role="alert"]')?.textContent).toContain(
        'Could not sign out of all devices',
      );
      expect(panel()?.querySelector('[role="alert"]')?.textContent).toContain(
        'Cannot reach the server',
      );
      expect(signOutAll.disabled).toBe(false);
      expect(session.isAuthenticated()).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('forgets an old error when the menu is closed and opened again', () => {
      const [, signOutAll] = openMenu();
      signOutAll.click();
      controller
        .expectOne('/api/v1/auth/logout-all')
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
      fixture.detectChanges();

      trigger()?.click();
      fixture.detectChanges();
      trigger()?.click();
      fixture.detectChanges();

      expect(panel()?.querySelector('[role="alert"]')).toBeNull();
    });

    it('signs out, tells the server, returns to the home page and shows the sign-in links again', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      trigger()?.click();
      fixture.detectChanges();

      (panel()?.querySelector('button') as HTMLButtonElement).click();
      fixture.detectChanges();

      controller
        .expectOne('/api/v1/auth/logout')
        .flush(null, { status: 204, statusText: 'No Content' });
      expect(session.isAuthenticated()).toBe(false);
      expect(navigate).toHaveBeenCalledWith('/');
      expect(panel()).toBeNull();
      expect(trigger()).toBeNull();
      expect(link('/auth/login')).not.toBeNull();
    });
  });
});
