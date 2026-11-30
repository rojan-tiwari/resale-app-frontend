import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { figure } from './chart-scale';

/**
 * One headline number: a label in sentence case, the value (semibold, proportional figures) and, optionally, a short note. With a `link` the whole tile
 * is a link to where the number can be acted on, and its accessible name is the label, the value and the note, in that order. `attention` marks a number
 * somebody must do something about (reports waiting): the marker is a word-bearing badge, never colour alone.
 */
@Component({
  selector: 'app-stat-tile',
  imports: [RouterLink, NgTemplateOutlet],
  host: { class: 'block' },
  template: `
    @if (link(); as target) {
      <a [routerLink]="target" class="card card-interactive block h-full p-4">
        <ng-container *ngTemplateOutlet="content" />
      </a>
    } @else {
      <div class="card h-full p-4">
        <ng-container *ngTemplateOutlet="content" />
      </div>
    }

    <ng-template #content>
      <p class="text-sm text-slate-700">{{ label() }}</p>
      <p
        class="mt-1 flex items-baseline gap-2 text-3xl font-semibold tracking-tight text-slate-900"
      >
        {{ figure(value()) }}
        @if (attention() && value() > 0) {
          <span class="badge badge-danger text-xs tracking-normal">Needs attention</span>
        }
      </p>
      @if (note()) {
        <p class="mt-1 text-xs text-slate-600">{{ note() }}</p>
      }
    </ng-template>
  `,
})
export class StatTile {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly note = input<string | null>(null);
  /** Router commands for a tile that leads somewhere. */
  readonly link = input<readonly string[] | null>(null);
  readonly attention = input(false);

  protected readonly figure = figure;
}
