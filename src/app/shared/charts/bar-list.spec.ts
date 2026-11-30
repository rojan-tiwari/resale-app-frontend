import { ComponentFixture, TestBed } from '@angular/core/testing';
import { words } from '../../testing/dom';
import { BarList, BarRow } from './bar-list';

describe('BarList', () => {
  let fixture: ComponentFixture<BarList>;
  let root: HTMLElement;

  const text = words;

  function render(rows: BarRow[]): void {
    fixture = TestBed.createComponent(BarList);
    fixture.componentRef.setInput('title', 'Live ads per category');
    fixture.componentRef.setInput('rows', rows);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.configureTestingModule({ imports: [BarList] }));

  it('is a labelled list with a name, a bar and a value on every row, in the order given', () => {
    render([
      { name: 'Electronics', value: 40 },
      { name: 'Books', value: 10 },
    ]);

    expect(root.querySelector('ul')?.getAttribute('aria-label')).toBe('Live ads per category');
    const rows = Array.from(root.querySelectorAll('li'));
    expect(rows.map((row) => text(row))).toEqual(['Electronics 40', 'Books 10']);
  });

  it('draws the longest bar full and the others in proportion, thin and rounded at the tip only', () => {
    render([
      { name: 'Electronics', value: 40 },
      { name: 'Books', value: 10 },
    ]);

    const bars = Array.from(root.querySelectorAll<HTMLElement>('li span.bg-brand-600'));
    expect(bars.map((bar) => bar.style.width)).toEqual(['100%', '25%']);
    expect(bars[0].className).toContain('rounded-r-[4px]');
    expect(bars[0].parentElement?.className).toContain('h-5');
    expect(bars[0].parentElement?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a long name cut short but whole in its title', () => {
    render([{ name: 'A very long category name that does not fit', value: 3 }]);

    const name = root.querySelector('li > span');
    expect(name?.className).toContain('truncate');
    expect(name?.getAttribute('title')).toBe('A very long category name that does not fit');
  });

  it('writes a large value compactly', () => {
    render([{ name: 'Vehicles', value: 12_500 }]);

    expect(text(root.querySelector('li'))).toBe('Vehicles 12.5K');
  });

  it('copes with nothing to show and with all zeros', () => {
    render([]);
    expect(root.querySelectorAll('li')).toHaveLength(0);

    render([{ name: 'Empty', value: 0 }]);
    expect((root.querySelector('li span.bg-brand-600') as HTMLElement).style.width).toBe('0%');
  });
});
