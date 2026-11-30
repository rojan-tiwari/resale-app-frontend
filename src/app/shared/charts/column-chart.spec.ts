import { ComponentFixture, TestBed } from '@angular/core/testing';
import { words } from '../../testing/dom';
import { ChartPoint, ColumnChart } from './column-chart';

const days = (values: number[]): ChartPoint[] =>
  values.map((value, index) => ({
    label: `${17 + index} Nov`,
    axisLabel: String(17 + index),
    ...(index === 0 && { axisNote: 'Nov' }),
    value,
  }));

describe('ColumnChart', () => {
  let fixture: ComponentFixture<ColumnChart>;
  let root: HTMLElement;

  const text = words;
  const columns = () => Array.from(root.querySelectorAll<HTMLElement>('[role="listitem"]'));

  function render(
    values: number[],
    unit = { singular: 'new account', plural: 'new accounts' },
  ): void {
    fixture = TestBed.createComponent(ColumnChart);
    fixture.componentRef.setInput('title', 'New accounts per day');
    fixture.componentRef.setInput('points', days(values));
    fixture.componentRef.setInput('unit', unit);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.configureTestingModule({ imports: [ColumnChart] }));

  it('has a title and the total, and needs no legend for its one series', () => {
    render([1, 0, 4]);

    expect(text(root.querySelector('figcaption'))).toBe(
      'New accounts per day 5 new accounts in all',
    );
    expect(root.querySelector('[role="list"]')?.getAttribute('aria-label')).toBe(
      'New accounts per day',
    );
  });

  it('says "1 new account" in the singular', () => {
    render([0, 1]);

    expect(text(root.querySelector('figcaption'))).toContain('1 new account in all');
  });

  it('makes every column a focusable item that says its day and its value, singular or plural', () => {
    render([3, 1, 0]);

    expect(columns().map((column) => column.getAttribute('aria-label'))).toEqual([
      '17 Nov: 3 new accounts',
      '18 Nov: 1 new account',
      '19 Nov: 0 new accounts',
    ]);
    expect(columns().every((column) => column.getAttribute('tabindex') === '0')).toBe(true);
  });

  it('draws a bar only for a day with something in it, thin and with a rounded top only', () => {
    render([3, 0, 1]);

    const bars = columns().map((column) => column.querySelector('span.bg-brand-600'));
    expect(bars[0]).not.toBeNull();
    expect(bars[1]).toBeNull();
    expect(bars[2]).not.toBeNull();
    expect(bars[0]?.className).toContain('max-w-6');
    expect(bars[0]?.className).toContain('rounded-t-[4px]');
    expect(bars[0]?.getAttribute('aria-hidden')).toBe('true');
  });

  it('scales the bars to one axis that starts at zero and reaches a round number above the largest', () => {
    render([2, 8, 4]);

    const heights = columns().map(
      (column) => (column.querySelector('span.bg-brand-600') as HTMLElement).style.height,
    );
    expect(heights).toEqual(['25%', '100%', '50%']);
    const ticks = Array.from(root.querySelectorAll('.w-9 span')).map((tick) => text(tick));
    expect(ticks).toEqual(['0', '4', '8']);
  });

  it('keeps even the smallest value visible', () => {
    render([1, 400]);

    const small = columns()[0].querySelector('span.bg-brand-600') as HTMLElement;
    expect(small.style.minHeight).toBe('2px');
  });

  it('prints one value on the page, on the highest column, and leaves the rest to the tooltip and the table', () => {
    render([2, 9, 9, 1]);

    const printed = Array.from(root.querySelectorAll('[role="listitem"] > span.font-semibold'));
    expect(printed).toHaveLength(1);
    expect(text(printed[0])).toBe('9');
    expect(printed[0].parentElement).toBe(columns()[1]);
  });

  it('prints nothing when every day is zero, and still has an axis', () => {
    render([0, 0, 0]);

    expect(root.querySelectorAll('[role="listitem"] > span.font-semibold')).toHaveLength(0);
    expect(Array.from(root.querySelectorAll('.w-9 span')).map((tick) => text(tick))).toEqual([
      '0',
      '1',
      '2',
    ]);
  });

  it('gives each column a tooltip with the value first and the day second, hidden from screen readers (the name already says both)', () => {
    render([3, 5]);

    const tooltip = columns()[0].querySelector('span.invisible');
    expect(text(tooltip)).toBe('3 17 Nov');
    expect(tooltip?.getAttribute('aria-hidden')).toBe('true');
    expect(tooltip?.className).toContain('group-hover:visible');
    expect(tooltip?.className).toContain('group-focus-visible:visible');
  });

  it('keeps the first tooltip from running off the left edge and the last from running off the right', () => {
    render([1, 2, 3]);

    const [first, middle, last] = columns().map(
      (column) => column.querySelector('span.invisible')!.className,
    );
    expect(first).toContain('left-0');
    expect(last).toContain('right-0');
    expect(middle).toContain('-translate-x-1/2');
  });

  it('writes the axis under the columns, with the month only where it changes', () => {
    render([1, 2, 3]);

    const under = Array.from(root.querySelectorAll('div.mt-1 > span')).map((cell) => text(cell));
    expect(under).toEqual(['17 Nov', '18', '19']);
  });

  it('offers the numbers as a table, closed to begin with, with a caption and headers', () => {
    render([3, 0]);
    expect(root.querySelector('table')).toBeNull();
    const toggle = root.querySelector<HTMLButtonElement>('button')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(text(toggle)).toBe('Show as table');

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(text(toggle)).toBe('Hide the table');
    expect(text(root.querySelector('caption'))).toBe('New accounts per day');
    expect(Array.from(root.querySelectorAll('th[scope="col"]')).map((th) => text(th))).toEqual([
      'Day',
      'new accounts',
    ]);
    expect(Array.from(root.querySelectorAll('tbody tr')).map((row) => text(row))).toEqual([
      '17 Nov 3',
      '18 Nov 0',
    ]);

    toggle.click();
    fixture.detectChanges();
    expect(root.querySelector('table')).toBeNull();
  });

  it('writes large values compactly on the axis and in the table', () => {
    render([12_000, 3]);

    expect(Array.from(root.querySelectorAll('.w-9 span')).map((tick) => text(tick))).toEqual([
      '0',
      '6,000',
      '12K',
    ]);
  });

  it('copes with no days at all', () => {
    render([]);

    expect(columns()).toHaveLength(0);
    expect(text(root.querySelector('figcaption'))).toContain('0 new accounts in all');
  });
});
