import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Privacy } from './privacy';
import { Terms } from './terms';

const LEGAL_URL = '/api/v1/system/legal';

describe.each([
  { name: 'Privacy', component: Privacy, heading: 'Privacy notice' },
  { name: 'Terms', component: Terms, heading: 'Terms of use' },
] as { name: string; component: Type<unknown>; heading: string }[])(
  '$name page',
  ({ component, heading }) => {
    let fixture: ComponentFixture<unknown>;
    let controller: HttpTestingController;
    let root: HTMLElement;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      });
      controller = TestBed.inject(HttpTestingController);
      fixture = TestBed.createComponent(component);
      root = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
    });

    afterEach(() => controller.verify());

    it('is readable at once, before the operator details have arrived', () => {
      expect(root.querySelector('h1')?.textContent).toContain(heading);
      expect(root.textContent).toContain('ResaleMarket');
      expect(root.textContent).toContain('Use the contact details');
      controller
        .expectOne(LEGAL_URL)
        .flush({ operatorName: 'ResaleMarket', contactEmail: '', termsVersion: '' });
    });

    it('names the operator, gives the contact address as a link and shows the version', () => {
      controller.expectOne(LEGAL_URL).flush({
        operatorName: 'Rojan Traders',
        contactEmail: 'privacy@resalemarket.example',
        termsVersion: '2026-12-01',
      });
      fixture.detectChanges();

      expect(root.textContent).toContain('Rojan Traders');
      expect(root.textContent).toContain('Version 2026-12-01');
      const mail = root.querySelector<HTMLAnchorElement>('a[href^="mailto:"]');
      expect(mail?.getAttribute('href')).toBe('mailto:privacy@resalemarket.example');
      expect(root.textContent).not.toContain('Use the contact details');
    });

    it('still reads properly when the operator details cannot be loaded', () => {
      controller.expectOne(LEGAL_URL).flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(root.querySelector('h1')?.textContent).toContain(heading);
      expect(root.textContent).toContain('Use the contact details');
      expect(root.querySelector('a[href^="mailto:"]')).toBeNull();
    });

    it('is a document with one h1, labelled sections and no heading level skipped', () => {
      controller
        .expectOne(LEGAL_URL)
        .flush({ operatorName: 'ResaleMarket', contactEmail: '', termsVersion: '' });

      expect(root.querySelectorAll('h1').length).toBe(1);
      const sections = Array.from(root.querySelectorAll('section[aria-labelledby]'));
      expect(sections.length).toBeGreaterThan(5);
      for (const section of sections) {
        const id = section.getAttribute('aria-labelledby') as string;
        expect(section.querySelector(`#${id}`)?.tagName).toBe('H2');
      }
      expect(root.querySelector('h3')).toBeNull();
    });
  },
);

describe('Privacy page content', () => {
  it('describes the choices people have and where to use them', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(Privacy);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne(LEGAL_URL)
      .flush({ operatorName: 'X', contactEmail: '', termsVersion: '' });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('a[href="/profile/data"]')).not.toBeNull();
    expect(root.querySelector('a[href="/terms"]')).not.toBeNull();
    expect(root.textContent).toContain('refresh_token');
    expect(root.textContent).toContain('What stays after you delete');
  });
});
