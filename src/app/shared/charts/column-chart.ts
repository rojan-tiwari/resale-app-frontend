import { Component, computed, input, signal } from '@angular/core';
import { axisTicks, figure, niceMaximum } from './chart-scale';

/** One column of a {@link ColumnChart}. */
export interface ChartPoint {
  /** What the column is, for its tooltip, its accessible name and the table: "17 Nov". */
  readonly label: string;
  /** The short text under the column: "17". */
  readonly axisLabel: string;
  /** A second line under the column, shown only where it helps (the month under the first day and under the 1st): "Nov". */
  readonly axisNote?: string;
  readonly value: number;
}

/**
 * A column chart of one measure over a run of days, in the quiet style of the rest of the app: thin columns (24px at most) with a rounded top and a
 * square foot on one baseline, hairline gridlines, one axis from zero, and a single value printed on the highest column; every other value is in the
 * tooltip (hover and keyboard focus show the same) and in the table behind "Show as table". One series, so the title names it and there is no legend.
 * The columns' colour is the brand colour; all text is in the text colours, never the data colour.
 *
 * Every column is a focusable item whose accessible name carries its label and value, so a screen reader needs neither the tooltip nor the picture.
 */
@Component({
  selector: 'app-column-chart',
  host: { class: 'block' },
  template: `
    <figure class="m-0">
      <figcaption class="flex flex-wrap items-baseline justify-between gap-2">
        <span class="text-sm font-semibold text-slate-900">{{ title() }}</span>
        <span class="text-sm text-slate-700"
          >{{ total() }} {{ total() === 1 ? unit().singular : unit().plural }} in all</span
        >
      </figcaption>

      <!-- Room above the plot for the top axis label and the value printed on the highest column, so neither runs into the title. -->
      <div class="mt-8 flex gap-2">
        <div
          class="relative h-40 w-9 shrink-0 text-right text-xs text-slate-600"
          aria-hidden="true"
        >
          @for (tick of ticks(); track tick) {
            <span
              class="absolute right-0 -translate-y-1/2 tabular-nums"
              [style.bottom.%]="percent(tick)"
              >{{ figure(tick) }}</span
            >
          }
        </div>

        <div class="min-w-0 flex-1">
          <div class="relative h-40">
            @for (tick of ticks(); track tick) {
              <span
                class="absolute inset-x-0 border-t border-slate-200"
                [class.border-slate-300]="tick === 0"
                [style.bottom.%]="percent(tick)"
                aria-hidden="true"
              ></span>
            }
            <div class="absolute inset-0 flex" role="list" [attr.aria-label]="title()">
              @for (point of points(); track point.label; let first = $first; let last = $last) {
                <div
                  role="listitem"
                  tabindex="0"
                  class="group relative flex h-full min-w-0 flex-1 items-end justify-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600"
                  [attr.aria-label]="describe(point)"
                >
                  @if (point.value > 0) {
                    <span
                      class="block w-full max-w-6 rounded-t-[4px] bg-brand-600 transition-colors group-hover:bg-brand-400 group-focus-visible:bg-brand-400"
                      [style.height.%]="percent(point.value)"
                      [style.min-height.px]="2"
                      aria-hidden="true"
                    ></span>
                  }
                  @if (point === highest()) {
                    <span
                      class="pointer-events-none absolute left-1/2 -translate-x-1/2 text-xs font-semibold text-slate-900 tabular-nums"
                      [style.bottom]="'calc(' + percent(point.value) + '% + 2px)'"
                      aria-hidden="true"
                      >{{ figure(point.value) }}</span
                    >
                  }
                  <span
                    class="pointer-events-none invisible absolute bottom-full z-10 mb-1 w-max max-w-40 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow group-hover:visible group-focus-visible:visible"
                    [class.left-0]="first"
                    [class.right-0]="last"
                    [class.left-1/2]="!first && !last"
                    [class.-translate-x-1/2]="!first && !last"
                    aria-hidden="true"
                  >
                    <span class="block text-sm font-semibold">{{ figure(point.value) }}</span>
                    <span class="block text-slate-200">{{ point.label }}</span>
                  </span>
                </div>
              }
            </div>
          </div>

          <div class="mt-1 flex text-xs text-slate-600" aria-hidden="true">
            @for (point of points(); track point.label) {
              <span class="min-w-0 flex-1 text-center">
                <span class="block">{{ point.axisLabel }}</span>
                <span class="block h-4">{{ point.axisNote ?? '' }}</span>
              </span>
            }
          </div>
        </div>
      </div>

      <div class="mt-2">
        <button
          type="button"
          class="text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
          [attr.aria-expanded]="tableOpen()"
          (click)="tableOpen.set(!tableOpen())"
        >
          {{ tableOpen() ? 'Hide the table' : 'Show as table' }}
        </button>
        @if (tableOpen()) {
          <table class="mt-2 w-full max-w-sm text-left text-sm">
            <caption class="sr-only">
              {{
                title()
              }}
            </caption>
            <thead>
              <tr class="border-b border-slate-200 text-slate-700">
                <th scope="col" class="py-1 pr-4 font-medium">Day</th>
                <th scope="col" class="py-1 text-right font-medium">{{ unit().plural }}</th>
              </tr>
            </thead>
            <tbody>
              @for (point of points(); track point.label) {
                <tr class="border-b border-slate-100">
                  <th scope="row" class="py-1 pr-4 font-normal text-slate-800">
                    {{ point.label }}
                  </th>
                  <td class="py-1 text-right text-slate-900 tabular-nums">
                    {{ figure(point.value) }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </figure>
  `,
})
export class ColumnChart {
  /** What the chart shows, as a sentence-case title: "New accounts per day". */
  readonly title = input.required<string>();
  readonly points = input.required<readonly ChartPoint[]>();
  /** How one unit is called, for the accessible names and the table: "new account" / "new accounts". */
  readonly unit = input<{ readonly singular: string; readonly plural: string }>({
    singular: 'one',
    plural: 'ones',
  });

  protected readonly tableOpen = signal(false);
  protected readonly figure = figure;

  protected readonly total = computed(() =>
    this.points().reduce((sum, point) => sum + point.value, 0),
  );
  private readonly axisMaximum = computed(() =>
    niceMaximum(Math.max(0, ...this.points().map((point) => point.value))),
  );
  protected readonly ticks = computed(() => axisTicks(this.axisMaximum()));

  /** The first of the highest columns, which alone carries a printed value; nothing when every column is zero. */
  protected readonly highest = computed<ChartPoint | null>(() => {
    const points = this.points();
    const top = Math.max(0, ...points.map((point) => point.value));
    return top > 0 ? (points.find((point) => point.value === top) ?? null) : null;
  });

  /** Where a value sits on the axis, 0 to 100. */
  protected percent(value: number): number {
    return (value / this.axisMaximum()) * 100;
  }

  protected describe(point: ChartPoint): string {
    return `${point.label}: ${point.value} ${point.value === 1 ? this.unit().singular : this.unit().plural}`;
  }
}
