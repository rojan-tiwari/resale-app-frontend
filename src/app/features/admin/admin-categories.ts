import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { AdminCategory } from '../../core/models/admin';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Toasts } from '../../core/notifications/toasts';
import { AdminApi } from '../../core/services/admin-api';
import { CategoryForm } from './category-form';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly tree: readonly AdminCategory[] }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };

/** The panel open on the page, if any. Only one is open at a time, so there is never a question about which form is which. */
type Panel =
  | { readonly kind: 'create'; readonly parentId: number | null }
  | { readonly kind: 'edit'; readonly id: number }
  | { readonly kind: 'hide'; readonly id: number };

/**
 * Category management: the whole tree with hidden categories marked, how many live ads each holds, and the means to add, edit, hide and show.
 * A category is never deleted (ads are filed under it) and never moves to another parent; hiding takes it, and its subcategories, off the pickers
 * and the public pages while ads already in it keep it. Hiding asks first and says how many live ads are affected.
 */
@Component({
  selector: 'app-admin-categories',
  imports: [NgTemplateOutlet, CategoryForm],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-xl font-bold tracking-tight text-slate-900">Categories</h2>
      <button type="button" class="btn btn-primary" (click)="openCreate(null)">
        Add a category
      </button>
    </div>
    <p class="mt-1 text-sm text-slate-600">
      A category is never deleted, because ads are filed under it. Hide one to take it off the
      pickers and the public pages.
    </p>

    @if (isCreating(null)) {
      <app-category-form
        class="mt-4"
        [parent]="null"
        [headingLevel]="3"
        (saved)="saved($event)"
        (cancelled)="close()"
      />
    }

    <div class="mt-6" aria-live="polite">
      @switch (state().kind) {
        @case ('loading') {
          <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading the categories">
            @for (placeholder of placeholders; track placeholder) {
              <div class="skeleton h-20" aria-hidden="true"></div>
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
          @if (tree().length === 0) {
            <div class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <h3 class="text-lg font-semibold text-slate-900">No categories yet</h3>
              <p class="mt-1 text-sm text-slate-600">Add the first one with the button above.</p>
            </div>
          } @else {
            <ul class="space-y-3">
              @for (root of tree(); track root.id) {
                <li class="card p-4">
                  <ng-container
                    *ngTemplateOutlet="row; context: { $implicit: root, parent: null }"
                  />
                  @if (root.children.length > 0) {
                    <ul class="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                      @for (child of root.children; track child.id) {
                        <li>
                          <ng-container
                            *ngTemplateOutlet="row; context: { $implicit: child, parent: root }"
                          />
                        </li>
                      }
                    </ul>
                  }
                  @if (isCreating(root.id)) {
                    <app-category-form
                      class="mt-4"
                      [parent]="root"
                      (saved)="saved($event)"
                      (cancelled)="close()"
                    />
                  }
                </li>
              }
            </ul>
          }
        }
      }
    </div>

    <ng-template #row let-category let-parent="parent">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <span class="break-words">{{ category.name }}</span>
            @if (!category.active) {
              <span class="badge badge-neutral">Hidden</span>
            }
            @if (parent && !parent.active) {
              <span class="badge badge-neutral">Parent hidden</span>
            }
          </h3>
          <p class="mt-0.5 text-sm text-slate-600">
            <code class="rounded bg-slate-100 px-1 text-xs">{{ category.slug }}</code>
            · {{ category.liveListings }} live {{ category.liveListings === 1 ? 'ad' : 'ads' }} ·
            position
            {{ category.sortOrder }}
          </p>
          @if (category.description) {
            <p class="mt-0.5 text-sm break-words text-slate-700">{{ category.description }}</p>
          }
        </div>
        <div class="flex flex-wrap gap-2">
          @if (!parent) {
            <button
              type="button"
              class="btn btn-ghost"
              [attr.aria-label]="'Add a subcategory to ' + category.name"
              (click)="openCreate(category.id)"
            >
              Add subcategory
            </button>
          }
          <button
            type="button"
            class="btn btn-secondary"
            [attr.aria-label]="'Edit ' + category.name"
            (click)="openEdit(category.id)"
          >
            Edit
          </button>
          @if (category.active) {
            <button
              type="button"
              class="btn btn-secondary"
              [attr.aria-label]="'Hide ' + category.name"
              (click)="openHide(category.id)"
            >
              Hide
            </button>
          } @else {
            <button
              type="button"
              class="btn btn-secondary"
              [attr.aria-label]="'Show ' + category.name"
              [disabled]="working() || (parent && !parent.active)"
              [attr.aria-describedby]="
                parent && !parent.active ? 'parent-hidden-' + category.id : null
              "
              (click)="show(category)"
            >
              Show
            </button>
          }
        </div>
      </div>
      @if (parent && !parent.active && !category.active) {
        <p [id]="'parent-hidden-' + category.id" class="mt-1 text-sm text-slate-600">
          Show {{ parent.name }} first: its subcategories are only reached through it.
        </p>
      }

      @if (isEditing(category.id)) {
        <app-category-form
          class="mt-4"
          [category]="category"
          (saved)="saved($event)"
          (cancelled)="close()"
        />
      }
      @if (isHiding(category.id)) {
        <div
          class="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4"
          role="alertdialog"
          [attr.aria-labelledby]="'hide-' + category.id"
        >
          <p [id]="'hide-' + category.id" class="text-sm font-medium text-slate-900">
            Hide {{ category.name }}?
            @if (category.liveListings > 0) {
              Its {{ category.liveListings }} live
              {{ category.liveListings === 1 ? 'ad stays' : 'ads stay' }} where
              {{ category.liveListings === 1 ? 'it is' : 'they are' }} and keep their category, but
              nobody can choose it for a new ad or browse it any more.
            } @else {
              Nobody will be able to choose it for a new ad or browse it.
            }
            @if (!parent && category.children.length > 0) {
              Its subcategories are hidden with it.
            }
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="working()"
              (click)="hide(category)"
            >
              {{ working() ? 'Hiding…' : 'Yes, hide it' }}
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              [disabled]="working()"
              (click)="close()"
            >
              Cancel
            </button>
          </div>
        </div>
      }
    </ng-template>
  `,
})
export class AdminCategories {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);

  protected readonly placeholders = [1, 2, 3];
  protected readonly state = signal<State>(LOADING);
  private readonly attempt = signal(0);

  protected readonly panel = signal<Panel | null>(null);
  protected readonly working = signal(false);

  constructor() {
    toObservable(this.attempt)
      .pipe(
        switchMap(() =>
          this.api.categories().pipe(
            map((tree): State => ({ kind: 'ready', tree })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected readonly tree = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.tree : [];
  });
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  protected isCreating(parentId: number | null): boolean {
    const panel = this.panel();
    return panel?.kind === 'create' && panel.parentId === parentId;
  }

  protected isEditing(id: number): boolean {
    const panel = this.panel();
    return panel?.kind === 'edit' && panel.id === id;
  }

  protected isHiding(id: number): boolean {
    const panel = this.panel();
    return panel?.kind === 'hide' && panel.id === id;
  }

  protected openCreate(parentId: number | null): void {
    this.panel.set({ kind: 'create', parentId });
  }

  protected openEdit(id: number): void {
    this.panel.set({ kind: 'edit', id });
  }

  protected openHide(id: number): void {
    this.panel.set({ kind: 'hide', id });
  }

  protected close(): void {
    this.panel.set(null);
  }

  /** The form saved a category: the tree is asked for again, because its address, position and counts may have moved it. */
  protected saved(category: AdminCategory): void {
    this.close();
    this.toasts.success(`${category.name} was saved.`);
    this.refresh();
  }

  protected hide(category: AdminCategory): void {
    this.setActive(category, false, `${category.name} is hidden.`);
  }

  protected show(category: AdminCategory): void {
    this.setActive(category, true, `${category.name} is shown again.`);
  }

  private setActive(category: AdminCategory, active: boolean, success: string): void {
    if (this.working()) {
      return;
    }
    this.working.set(true);
    this.api.setCategoryActive(category.id, active).subscribe({
      next: () => {
        this.working.set(false);
        this.close();
        this.toasts.success(success);
        this.refresh();
      },
      error: (error: unknown) => {
        this.working.set(false);
        this.toasts.error(toApiError(error).message);
        this.close();
        this.refresh(); // the tree is not as the page showed it: show it as it is now
      },
    });
  }

  /** Reads the tree again without the placeholders; a failure leaves the page as it is. */
  private refresh(): void {
    this.api.categories().subscribe({
      next: (tree) => this.state.set({ kind: 'ready', tree }),
      error: () => undefined,
    });
  }
}
