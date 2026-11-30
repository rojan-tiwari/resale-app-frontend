import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  AdminCategory,
  CATEGORY_DESCRIPTION_MAX,
  CATEGORY_ICON_MAX,
  CATEGORY_NAME_MAX,
  CATEGORY_NAME_MIN,
  CATEGORY_SLUG_MAX,
  CATEGORY_SLUG_PATTERN,
  CATEGORY_SORT_MAX,
  CategoryDraft,
} from '../../core/models/admin';
import { toApiError } from '../../core/models/api-error';
import { AdminApi } from '../../core/services/admin-api';
import { FormSupport } from '../../shared/forms/form-support';

type FieldName = 'name' | 'slug' | 'icon' | 'description' | 'sortOrder';

/**
 * The form for adding a category (or a subcategory of `parent`) and for editing one (`category`). It sends the draft itself and tells its page what
 * came back. Everything but the name is optional: an address is made from the name, and a position puts the category last.
 */
@Component({
  selector: 'app-category-form',
  imports: [ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <form
      class="rounded-xl border border-slate-300 bg-slate-50 p-4"
      [formGroup]="form"
      (ngSubmit)="submit()"
      novalidate
    >
      <p
        role="heading"
        [attr.aria-level]="headingLevel()"
        class="text-sm font-semibold text-slate-900"
      >
        {{ heading() }}
      </p>

      @if (submitError(); as message) {
        <p
          class="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          role="alert"
        >
          {{ message }}
        </p>
      }

      <div class="mt-3 grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="field-label" [for]="id('name')">Name</label>
          @let nameError = fieldError('name');
          <input
            [id]="id('name')"
            type="text"
            class="field-input"
            formControlName="name"
            autocomplete="off"
            aria-required="true"
            [attr.aria-describedby]="id('name') + '-error'"
            [attr.aria-invalid]="nameError ? 'true' : null"
          />
          <p [id]="id('name') + '-error'" class="field-error" [hidden]="!nameError">
            {{ nameError }}
          </p>
        </div>

        <div>
          <label class="field-label" [for]="id('slug')">Address</label>
          @let slugError = fieldError('slug');
          <input
            [id]="id('slug')"
            type="text"
            class="field-input"
            formControlName="slug"
            autocomplete="off"
            spellcheck="false"
            [attr.aria-describedby]="id('slug') + '-hint ' + id('slug') + '-error'"
            [attr.aria-invalid]="slugError ? 'true' : null"
          />
          <p [id]="id('slug') + '-hint'" class="mt-1.5 text-sm text-slate-600">
            {{
              editing()
                ? 'Part of the web address, like toys-games.'
                : 'Left empty, it is made from the name.'
            }}
          </p>
          <p [id]="id('slug') + '-error'" class="field-error" [hidden]="!slugError">
            {{ slugError }}
          </p>
        </div>

        <div>
          <label class="field-label" [for]="id('sortOrder')">Position</label>
          @let sortError = fieldError('sortOrder');
          <input
            [id]="id('sortOrder')"
            type="number"
            inputmode="numeric"
            min="0"
            step="1"
            class="field-input"
            formControlName="sortOrder"
            [attr.aria-describedby]="id('sortOrder') + '-hint ' + id('sortOrder') + '-error'"
            [attr.aria-invalid]="sortError ? 'true' : null"
          />
          <p [id]="id('sortOrder') + '-hint'" class="mt-1.5 text-sm text-slate-600">
            {{
              editing() ? 'Lowest comes first.' : 'Lowest comes first. Left empty, it goes last.'
            }}
          </p>
          <p [id]="id('sortOrder') + '-error'" class="field-error" [hidden]="!sortError">
            {{ sortError }}
          </p>
        </div>

        <div>
          <label class="field-label" [for]="id('icon')">Icon</label>
          @let iconError = fieldError('icon');
          <input
            [id]="id('icon')"
            type="text"
            class="field-input"
            formControlName="icon"
            autocomplete="off"
            spellcheck="false"
            [attr.aria-describedby]="id('icon') + '-error'"
            [attr.aria-invalid]="iconError ? 'true' : null"
          />
          <p [id]="id('icon') + '-error'" class="field-error" [hidden]="!iconError">
            {{ iconError }}
          </p>
        </div>

        <div>
          <label class="field-label" [for]="id('description')">Description</label>
          @let descriptionError = fieldError('description');
          <input
            [id]="id('description')"
            type="text"
            class="field-input"
            formControlName="description"
            autocomplete="off"
            [attr.aria-describedby]="id('description') + '-error'"
            [attr.aria-invalid]="descriptionError ? 'true' : null"
          />
          <p [id]="id('description') + '-error'" class="field-error" [hidden]="!descriptionError">
            {{ descriptionError }}
          </p>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap gap-2">
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          {{ saving() ? 'Saving…' : editing() ? 'Save changes' : 'Add category' }}
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          [disabled]="saving()"
          (click)="cancelled.emit()"
        >
          Cancel
        </button>
      </div>
    </form>
  `,
})
export class CategoryForm {
  private readonly api = inject(AdminApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The category being edited, or null when one is being added. */
  readonly category = input<AdminCategory | null>(null);
  /** The level of its heading in the page: 4 inside a category's row, 3 when the form stands directly under the page's own heading. */
  readonly headingLevel = input<3 | 4>(4);
  /** The top-level category a subcategory is being added to, or null for a top-level one. */
  readonly parent = input<AdminCategory | null>(null);

  /** The category as the server saved it. */
  readonly saved = output<AdminCategory>();
  readonly cancelled = output<void>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [
      '',
      [
        Validators.required,
        Validators.minLength(CATEGORY_NAME_MIN),
        Validators.maxLength(CATEGORY_NAME_MAX),
      ],
    ],
    slug: [
      '',
      [Validators.maxLength(CATEGORY_SLUG_MAX), Validators.pattern(CATEGORY_SLUG_PATTERN)],
    ],
    icon: ['', [Validators.maxLength(CATEGORY_ICON_MAX)]],
    description: ['', [Validators.maxLength(CATEGORY_DESCRIPTION_MAX)]],
    sortOrder: ['' as number | '', [Validators.min(0), Validators.max(CATEGORY_SORT_MAX)]],
  });

  /** Several forms can be open at once (one per row), so every id carries the category it belongs to. */
  private readonly prefix = computed(
    () => `category-${this.category()?.id ?? `new-${this.parent()?.id ?? 'root'}`}`,
  );

  protected readonly support: FormSupport<FieldName>;

  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  protected id(field: FieldName): string {
    return `${this.prefix()}-${field}`;
  }

  protected editing(): boolean {
    return this.category() !== null;
  }

  protected heading(): string {
    const category = this.category();
    if (category) {
      return `Edit ${category.name}`;
    }
    const parent = this.parent();
    return parent ? `Add a subcategory to ${parent.name}` : 'Add a category';
  }

  /** The words for a field's problem; the pattern of an address has its own, because the stock ones do not know it. */
  protected fieldError(field: FieldName): string | null {
    const control = this.form.get(field);
    if (control?.errors?.['pattern'] && (control.touched || this.support.submitted())) {
      return 'Use lower-case letters, digits and single hyphens, like toys-games.';
    }
    if (control?.errors?.['min'] && (control.touched || this.support.submitted())) {
      return 'Enter 0 or more.';
    }
    if (control?.errors?.['max'] && (control.touched || this.support.submitted())) {
      return `Use at most ${CATEGORY_SORT_MAX}.`;
    }
    return this.support.errorOf(field);
  }

  constructor() {
    const prefix = this.prefix;
    this.support = new FormSupport<FieldName>(this.form, {
      // Read when focus moves to a field, by which time the inputs are set.
      get idPrefix() {
        return prefix();
      },
      host: this.host,
      order: ['name', 'slug', 'sortOrder', 'icon', 'description'],
      requiredMessages: { name: 'Enter a name.' },
    });

    // Once the form is on screen: fill it from the category being edited, and put the cursor in the first field.
    afterNextRender(() => {
      const category = this.category();
      if (category) {
        this.form.setValue({
          name: category.name,
          slug: category.slug,
          icon: category.icon ?? '',
          description: category.description ?? '',
          sortOrder: category.sortOrder,
        });
      }
      this.host.nativeElement.querySelector<HTMLElement>('input')?.focus();
    });
  }

  protected submit(): void {
    if (this.saving() || !this.support.attempt()) {
      return;
    }
    const value = this.form.getRawValue();
    const category = this.category();
    const draft: CategoryDraft = {
      parentId: category ? category.parentId : (this.parent()?.id ?? null),
      name: value.name.trim(),
      slug: value.slug.trim() === '' ? null : value.slug.trim(),
      icon: value.icon.trim() === '' ? null : value.icon.trim(),
      description: value.description.trim() === '' ? null : value.description.trim(),
      sortOrder:
        value.sortOrder === '' || value.sortOrder === null ? null : Number(value.sortOrder),
    };
    this.saving.set(true);
    this.submitError.set(null);
    const request = category
      ? this.api.updateCategory(category.id, draft)
      : this.api.createCategory(draft);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const failure = toApiError(error);
        if (this.support.showServerErrors(failure)) {
          return;
        }
        if (failure.status === 409) {
          this.support.showFieldError('name', failure.message);
          return;
        }
        this.submitError.set(failure.message);
      },
    });
  }
}
