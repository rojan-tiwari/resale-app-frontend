import { Component, computed, input } from '@angular/core';
import { figure } from './chart-scale';

/** One row of a {@link BarList}. */
export interface BarRow {
  readonly name: string;
  readonly value: number;
}

/**
 * Ranked horizontal bars, one per row, largest first: a name, a thin bar on a shared baseline and the value at the tip. For comparing a handful of
 * named things by one measure (the categories with the most ads). One colour for every bar, because the bar's length already says "more"; the
 * name and the value are in the text colours. It is a list of names and numbers first, so it needs no separate table.
 */
@Component({
  selector: 'app-bar-list',
  host: { class: 'block' },
  template: `
    <ul class="space-y-2" [attr.aria-label]="title()">
      @for (row of rows(); track row.name) {
        <li class="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
          <span class="truncate text-slate-800" [attr.title]="row.name">{{ row.name }}</span>
          <span class="block h-5" aria-hidden="true">
            <span
              class="block h-full max-w-full min-w-0.5 rounded-r-[4px] bg-brand-600"
              [style.width.%]="width(row.value)"
            ></span>
          </span>
          <span class="text-right font-semibold text-slate-900 tabular-nums">{{
            figure(row.value)
          }}</span>
        </li>
      }
    </ul>
  `,
})
export class BarList {
  readonly title = input.required<string>();
  readonly rows = input.required<readonly BarRow[]>();

  protected readonly figure = figure;
  private readonly largest = computed(() => Math.max(1, ...this.rows().map((row) => row.value)));

  protected width(value: number): number {
    return (value / this.largest()) * 100;
  }
}
