import { LowerCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import {
  AUDIT_ACTIONS,
  AUDIT_TARGETS,
  AuditAction,
  AuditLogEntry,
  AuditTarget,
  auditActionLabel,
  auditTargetLabel,
} from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Page } from '../../core/models/page';
import { AdminApi } from '../../core/services/admin-api';
import { Pager } from '../../shared/components/pager';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly page: Page<AuditLogEntry> }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };
const PAGE_SIZE = 20;

/** One fact of an audited action, ready to show: "Reason: Repeated scam listings". */
export interface DetailRow {
  readonly label: string;
  readonly value: string;
}

/** The facts of an entry as rows. Names such as `listingRemoved` become "Listing removed"; objects and lists are shown as text. */
export function detailRows(details: Readonly<Record<string, unknown>>): readonly DetailRow[] {
  return Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => ({
      label: key
        .replace(
          /([a-z])([A-Z])/g,
          (_, before: string, capital: string) => `${before} ${capital.toLowerCase()}`,
        )
        .replace(/^./, (first) => first.toUpperCase()),
      value:
        typeof value === 'string'
          ? value
          : typeof value === 'object'
            ? JSON.stringify(value)
            : String(value),
    }));
}

/**
 * The administrator audit trail: who did what to what, when and from where, newest first. It can be narrowed by the kind of action and the
 * kind of thing it was done to. Nothing here can change an entry: the trail is append-only.
 */
@Component({
  selector: 'app-audit-log',
  imports: [Pager, NepalDatePipe, LowerCasePipe],
  template: `
    <h2 class="text-xl font-bold tracking-tight text-slate-900">Audit trail</h2>
    <p class="mt-1 text-sm text-slate-600">
      Every administrative action is recorded here with who did it. Entries cannot be changed.
    </p>

    <div class="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label class="field-label" for="audit-action">Action</label>
        <select
          id="audit-action"
          class="field-input"
          [value]="action() ?? ''"
          (change)="chooseAction($event)"
        >
          <option value="">All actions</option>
          @for (option of actions; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
      <div>
        <label class="field-label" for="audit-target">Done to</label>
        <select
          id="audit-target"
          class="field-input"
          [value]="target() ?? ''"
          (change)="chooseTarget($event)"
        >
          <option value="">Everything</option>
          @for (option of targets; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
    </div>

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading the audit trail">
            @for (placeholder of placeholders; track placeholder) {
              <div class="skeleton h-16" aria-hidden="true"></div>
            }
          </div>
        }
        @case ('error') {
          <div class="card p-6" role="alert">
            <p class="text-sm text-slate-700">{{ errorMessage() }}</p>
            <button type="button" class="btn btn-primary mt-4" (click)="retry()">Try again</button>
          </div>
        }
        @case ('ready') {
          @if (entries().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <h3 class="text-lg font-semibold text-slate-900">Nothing recorded</h3>
              <p class="mt-1 text-sm text-slate-600">
                {{
                  filtered()
                    ? 'No entry matches these filters.'
                    : 'No administrative action has been taken yet.'
                }}
              </p>
            </div>
          } @else {
            <ul class="space-y-3">
              @for (entry of entries(); track entry.id) {
                <li class="card p-4">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 class="font-semibold text-slate-900">{{ actionLabel(entry.action) }}</h3>
                    <time class="text-sm text-slate-600" [attr.datetime]="entry.createdAt">{{
                      entry.createdAt | nepalDate: 'datetime'
                    }}</time>
                  </div>
                  <p class="mt-1 text-sm text-slate-700">
                    By <span class="font-medium">{{ entry.actorEmail ?? 'the system' }}</span>
                    @if (entry.targetId) {
                      on {{ targetLabel(entry.targetType) | lowercase }}
                      <code class="rounded bg-slate-100 px-1 text-xs break-all">{{
                        entry.targetId
                      }}</code>
                    }
                  </p>
                  @if (rows(entry).length > 0) {
                    <details class="mt-2 text-sm">
                      <summary class="cursor-pointer font-medium text-brand-700">Details</summary>
                      <dl class="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
                        @for (row of rows(entry); track row.label) {
                          <dt class="font-medium text-slate-800">{{ row.label }}</dt>
                          <dd class="break-words text-slate-700">{{ row.value }}</dd>
                        }
                      </dl>
                    </details>
                  }
                  @if (entry.ipAddress) {
                    <p class="mt-2 text-xs text-slate-600">From {{ entry.ipAddress }}</p>
                  }
                </li>
              }
            </ul>
            <app-pager
              class="mt-6"
              [page]="page().page"
              [totalPages]="page().totalPages"
              (pageChange)="pageIndex.set($event)"
            />
          }
        }
      }
    </div>
  `,
})
export class AuditLog {
  private readonly api = inject(AdminApi);

  protected readonly actions = AUDIT_ACTIONS;
  protected readonly targets = AUDIT_TARGETS;
  protected readonly placeholders = [1, 2, 3, 4];

  protected readonly action = signal<AuditAction | null>(null);
  protected readonly target = signal<AuditTarget | null>(null);
  protected readonly pageIndex = signal(0);
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);

  constructor() {
    toObservable(
      computed(() => ({
        action: this.action(),
        target: this.target(),
        page: this.pageIndex(),
        attempt: this.attempt(),
      })),
    )
      .pipe(
        switchMap(({ action, target, page }) =>
          this.api.auditLogs({ action, targetType: target }, page, PAGE_SIZE).pipe(
            map((result): State => ({ kind: 'ready', page: result })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected readonly page = computed(() => {
    const state = this.state();
    return state.kind === 'ready'
      ? state.page
      : {
          content: [],
          page: 0,
          size: PAGE_SIZE,
          totalElements: 0,
          totalPages: 0,
          first: true,
          last: true,
        };
  });
  protected readonly entries = computed(() => this.page().content);
  protected readonly filtered = computed(() => this.action() !== null || this.target() !== null);
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected chooseAction(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.action.set(value === '' ? null : (value as AuditAction));
    this.pageIndex.set(0);
  }

  protected chooseTarget(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.target.set(value === '' ? null : (value as AuditTarget));
    this.pageIndex.set(0);
  }

  protected actionLabel(action: AuditAction): string {
    return auditActionLabel(action);
  }

  protected targetLabel(target: AuditTarget): string {
    return auditTargetLabel(target);
  }

  protected rows(entry: AuditLogEntry): readonly DetailRow[] {
    return detailRows(entry.details);
  }
}
