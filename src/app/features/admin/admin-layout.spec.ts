import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ADMIN_PAGES, AdminLayout } from './admin-layout';

describe('AdminLayout', () => {
  let fixture: ComponentFixture<AdminLayout>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminLayout],
      providers: [provideRouter([{ path: '**', children: [] }])],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminLayout);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('has a title and one link to every administration page, in a labelled navigation', () => {
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Administration');
    const nav = root.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Administration');
    const links = Array.from(nav?.querySelectorAll('a') ?? []);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      ADMIN_PAGES.map((page) => `/admin/${page.path}`),
    );
    expect(links.map((link) => link.textContent?.trim())).toEqual(
      ADMIN_PAGES.map((page) => page.label),
    );
  });

  it('marks the page being shown as the current one', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/audit-log');
    fixture.detectChanges();

    const current = root.querySelector('nav a[aria-current="page"]');
    expect(current?.getAttribute('href')).toBe('/admin/audit-log');
  });
});
