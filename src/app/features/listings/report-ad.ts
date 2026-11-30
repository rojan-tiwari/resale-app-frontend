import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { toApiError } from '../../core/models/api-error';
import { REPORT_DESCRIPTION_MAX, REPORT_REASONS, ReportReason } from '../../core/models/report';
import { Toasts } from '../../core/notifications/toasts';
import { ReportApi } from '../../core/services/report-api';

/**
 * "Report this ad" on the ad page: a signed-in person says why an ad looks wrong (a scam, a misleading description, a prohibited item, a
 * duplicate, spam, or something else that needs a few words). Nothing is sent until they press the button; the outcome arrives as a
 * notification. A visitor is offered the sign-in page, which brings them back. The page that shows this decides who gets to see it: not the seller
 * of the ad, and only while the ad is live.
 */
@Component({
  selector: 'app-report-ad',
  imports: [RouterLink],
  host: { class: 'block' },
  template: `
    @switch (session.status()) {
      @case ('authenticated') {
        @if (reported()) {
          <p class="text-sm text-slate-700" role="status">
            You reported this ad. We will tell you what we decide.
          </p>
        } @else if (!open()) {
          <button #trigger type="button" class="btn btn-ghost w-full" (click)="show()">
            Report this ad
          </button>
        } @else {
          <form
            class="rounded-xl border border-slate-300 bg-slate-50 p-4"
            (submit)="submit($event)"
            novalidate
          >
            <fieldset>
              <legend class="text-sm font-semibold text-slate-900">
                Why are you reporting this ad?
              </legend>
              <div class="mt-2 space-y-1">
                @for (option of reasons; track option.value) {
                  <label
                    class="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-sm text-slate-800 hover:bg-white"
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      class="size-4 accent-brand-600"
                      [id]="'report-reason-' + option.value"
                      [value]="option.value"
                      [checked]="reason() === option.value"
                      (change)="pick(option.value)"
                    />
                    {{ option.label }}
                  </label>
                }
              </div>
              @if (reasonError(); as message) {
                <p class="field-error" role="alert">{{ message }}</p>
              }
            </fieldset>

            <div class="mt-3">
              <label class="field-label" for="report-description">
                {{
                  reason() === 'OTHER'
                    ? 'What is wrong with this ad?'
                    : 'Anything else we should know? (optional)'
                }}
              </label>
              <textarea
                id="report-description"
                class="field-input"
                rows="3"
                [attr.maxlength]="descriptionMax"
                [attr.aria-required]="reason() === 'OTHER' ? 'true' : null"
                [attr.aria-invalid]="descriptionError() ? 'true' : null"
                aria-describedby="report-description-error"
                [value]="description()"
                (input)="type($event)"
              ></textarea>
              <p id="report-description-error" class="field-error" [hidden]="!descriptionError()">
                {{ descriptionError() }}
              </p>
            </div>

            @if (submitError(); as message) {
              <p
                class="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
                role="alert"
              >
                {{ message }}
              </p>
            }

            <div class="mt-4 flex flex-wrap gap-2">
              <button type="submit" class="btn btn-primary" [disabled]="sending()">
                {{ sending() ? 'Sending…' : 'Send report' }}
              </button>
              <button
                type="button"
                class="btn btn-secondary"
                [disabled]="sending()"
                (click)="hide()"
              >
                Cancel
              </button>
            </div>
          </form>
        }
      }
      @case ('anonymous') {
        <a
          routerLink="/auth/login"
          [queryParams]="{ returnUrl: '/listings/' + listingId() }"
          class="btn btn-ghost w-full"
          >Sign in to report this ad</a
        >
      }
    }
  `,
})
export class ReportAd {
  protected readonly session = inject(AuthSession);
  private readonly api = inject(ReportApi);
  private readonly toasts = inject(Toasts);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly listingId = input.required<string>();

  protected readonly reasons = REPORT_REASONS;
  protected readonly descriptionMax = REPORT_DESCRIPTION_MAX;

  protected readonly open = signal(false);
  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly description = signal('');
  protected readonly reasonError = signal<string | null>(null);
  protected readonly descriptionError = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly sending = signal(false);
  /** The person has a report about this ad that nobody has decided on yet, so another is not offered. */
  protected readonly reported = signal(false);
  protected readonly needsDescription = computed(() => this.reason() === 'OTHER');

  protected show(): void {
    this.open.set(true);
    // The form is drawn on the next change detection; focus goes to its first choice once it exists.
    queueMicrotask(() =>
      this.host.nativeElement.querySelector<HTMLElement>('input[type="radio"]')?.focus(),
    );
  }

  protected hide(): void {
    this.open.set(false);
    this.reasonError.set(null);
    this.descriptionError.set(null);
    this.submitError.set(null);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('button')?.focus());
  }

  protected pick(reason: ReportReason): void {
    this.reason.set(reason);
    this.reasonError.set(null);
    this.descriptionError.set(null);
  }

  protected type(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
    this.descriptionError.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) {
      return;
    }
    const reason = this.reason();
    const description = this.description().trim();
    if (reason === null) {
      this.reasonError.set('Choose why you are reporting this ad.');
      this.host.nativeElement.querySelector<HTMLElement>('input[type="radio"]')?.focus();
      return;
    }
    if (reason === 'OTHER' && description === '') {
      this.descriptionError.set('Tell us what is wrong with this ad.');
      this.host.nativeElement.querySelector<HTMLElement>('#report-description')?.focus();
      return;
    }
    if (description.length > REPORT_DESCRIPTION_MAX) {
      this.descriptionError.set(`Use at most ${REPORT_DESCRIPTION_MAX} characters.`);
      return;
    }
    this.sending.set(true);
    this.submitError.set(null);
    this.api
      .file({
        listingId: this.listingId(),
        reason,
        description: description === '' ? null : description,
      })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.reported.set(true);
          this.toasts.success('Thank you. We will look at this ad.');
        },
        error: (error: unknown) => {
          this.sending.set(false);
          const failure = toApiError(error);
          const fieldMessage = failure.fieldMessage('description');
          if (fieldMessage) {
            this.descriptionError.set(fieldMessage);
          } else if (failure.status === 409) {
            // A report of this ad is already waiting for a decision: say so, and stop offering another.
            this.reported.set(true);
            this.toasts.info(failure.message);
          } else {
            this.submitError.set(failure.message);
          }
        },
      });
  }
}
