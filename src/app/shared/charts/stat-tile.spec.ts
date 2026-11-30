import { ComponentFixture, TestBed } from '@angular/core/testing';
import { words } from '../../testing/dom';
import { provideRouter } from '@angular/router';
import { StatTile } from './stat-tile';

describe('StatTile', () => {
  let fixture: ComponentFixture<StatTile>;
  let root: HTMLElement;

  const text = words;

  function render(inputs: Record<string, unknown>): void {
    fixture = TestBed.createComponent(StatTile);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() =>
    TestBed.configureTestingModule({ imports: [StatTile], providers: [provideRouter([])] }),
  );

  it('shows the label and the value, and is not a link without somewhere to go', () => {
    render({ label: 'Active', value: 90 });

    expect(text(root)).toBe('Active 90');
    expect(root.querySelector('a')).toBeNull();
  });

  it('writes a large value compactly and a mid-sized one with its grouping', () => {
    render({ label: 'Messages', value: 12_500 });
    expect(text(root)).toBe('Messages 12.5K');

    render({ label: 'Views', value: 1234 });
    expect(text(root)).toBe('Views 1,234');
  });

  it('shows a note under the value', () => {
    render({ label: 'Live ads', value: 3, note: '2 for sale, 1 reserved' });

    expect(text(root)).toBe('Live ads 3 2 for sale, 1 reserved');
  });

  it('becomes one link, named by what it shows, when it leads somewhere', () => {
    render({
      label: 'Reports waiting',
      value: 4,
      note: '3 new, 1 under review',
      link: ['/admin', 'reports'],
    });

    const link = root.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/admin/reports');
    expect(text(link)).toBe('Reports waiting 4 3 new, 1 under review');
  });

  it('says in words that a number needs attention, but only when there is something', () => {
    render({ label: 'Reports waiting', value: 4, attention: true });
    expect(text(root.querySelector('.badge-danger'))).toBe('Needs attention');

    render({ label: 'Reports waiting', value: 0, attention: true });
    expect(root.querySelector('.badge-danger')).toBeNull();
  });

  it('does not mark an ordinary number', () => {
    render({ label: 'Active', value: 5 });

    expect(root.querySelector('.badge-danger')).toBeNull();
  });
});
