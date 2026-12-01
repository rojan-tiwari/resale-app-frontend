import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Footer } from './footer';

describe('Footer', () => {
  it('links to the terms of use and the privacy notice from every page, in a labelled navigation', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Footer);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nav[aria-label="Legal"]')).not.toBeNull();
    expect(root.querySelector('a[href="/terms"]')?.textContent).toContain('Terms of use');
    expect(root.querySelector('a[href="/privacy"]')?.textContent).toContain('Privacy notice');
  });
});
