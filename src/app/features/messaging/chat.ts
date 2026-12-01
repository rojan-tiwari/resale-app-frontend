import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  catchError,
  defer,
  exhaustMap,
  expand,
  filter,
  finalize,
  forkJoin,
  interval,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { ApiError, toApiError } from '../../core/models/api-error';
import { Conversation, Message, MessageRun } from '../../core/models/messaging';
import { Toasts } from '../../core/notifications/toasts';
import { MessagingApi } from '../../core/services/messaging-api';
import { FormSupport } from '../../shared/forms/form-support';
import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';
import { NprPipe } from '../../shared/pipes/npr-pipe';
import { maxCharacters } from '../../shared/validators/form-validators';

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly conversation: Conversation; readonly run: MessageRun }
  | { readonly kind: 'error'; readonly error: ApiError };

const LOADING: State = { kind: 'loading' };

/** How often an open chat asks what arrived. */
export const POLL_INTERVAL_MS = 5000;
/** The longest message the server accepts. */
export const MAX_MESSAGE_LENGTH = 2000;
/** Within this many pixels of the end, the chat counts as "at the bottom" and follows new messages. */
const NEAR_BOTTOM_PX = 80;

/**
 * One conversation (`/messages/:id`): who it is with, the ad it is about, the messages oldest first, and a box to write in. The newest messages are loaded first and older ones on request. While
 * the chat is open it asks every few seconds what arrived (only while the tab is visible), and follows new messages when the reader is at the bottom; if they are reading
 * further up it offers a button instead of moving the page under them. Messages are shown as the plain text they are.
 *
 * Enter sends and Shift+Enter starts a new line (not while a Nepali or other input method is composing a character). A message the server refuses stays in the box,
 * with the reason beside it.
 */
@Component({
  selector: 'app-chat',
  host: { '(document:visibilitychange)': 'markReadIfSeen()' },
  imports: [RouterLink, ReactiveFormsModule, NepalDatePipe, NprPipe],
  template: `
    <section class="container-page max-w-3xl py-6 sm:py-8">
      <a
        routerLink="/messages"
        class="text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
        >All messages</a
      >

      @switch (state().kind) {
        @case ('loading') {
          <div class="mt-4 space-y-3" role="status" aria-busy="true" aria-label="Loading the conversation">
            <div class="skeleton h-20" aria-hidden="true"></div>
            <div class="skeleton h-64" aria-hidden="true"></div>
          </div>
        }
        @case ('error') {
          @if (notFound()) {
            <div class="card mt-4 p-6">
              <h1 class="text-lg font-semibold text-slate-900">Conversation not found</h1>
              <p class="mt-1 text-sm text-slate-700">
                It may not exist, or it may belong to somebody else.
              </p>
              <a routerLink="/messages" class="btn btn-primary mt-4">Back to your messages</a>
            </div>
          } @else {
            <div class="card mt-4 p-6" role="alert">
              <p class="text-sm text-slate-700">{{ errorMessage() }}</p>
              <button type="button" class="btn btn-primary mt-4" (click)="retry()">
                Try again
              </button>
            </div>
          }
        }
        @case ('ready') {
          @if (conversation(); as chat) {
            <header class="card mt-4 flex items-center gap-3 p-3">
              <span
                class="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-600"
                aria-hidden="true"
              >
                @if (chat.listing?.primaryImage; as photo) {
                  <img
                    [src]="photo.url"
                    alt=""
                    decoding="async"
                    class="absolute inset-0 size-full object-cover"
                  />
                } @else {
                  <svg
                    class="size-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="9" cy="10" r="1.6" />
                    <path d="m4 18 5-5 3 3 3-3 5 5" />
                  </svg>
                }
              </span>
              <div class="min-w-0 flex-1">
                <h1 class="truncate text-lg font-bold text-slate-900">{{ personName() }}</h1>
                @if (chat.listing; as ad) {
                  <p class="truncate text-sm text-slate-700">
                    <a
                      [routerLink]="['/listings', chat.listingId]"
                      class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                      >{{ ad.title }}</a
                    >
                    · {{ ad.price | npr }}
                  </p>
                } @else {
                  <p class="text-sm text-slate-700">This ad is no longer available.</p>
                }
              </div>
              @if (chat.listing?.status === 'SOLD') {
                <span class="badge badge-danger shrink-0">Sold</span>
              }
            </header>

            <!-- "relative": the hidden "You wrote:" labels are absolutely positioned, and without a positioned parent they would sit
                 outside this scrolling box and make the whole page as tall as the conversation is long. -->
            <div
              #thread
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              tabindex="0"
              [attr.aria-label]="'Messages with ' + personName()"
              class="card relative mt-3 h-[55vh] min-h-72 overflow-y-auto p-3 sm:p-4"
              (scroll)="onScroll()"
            >
              @if (hasOlder()) {
                <button
                  type="button"
                  class="btn btn-secondary mx-auto mb-3 flex"
                  [disabled]="loadingOlder()"
                  (click)="loadOlder()"
                >
                  {{ loadingOlder() ? 'Loading…' : 'Load older messages' }}
                </button>
              }
              @if (messages().length === 0) {
                <p class="py-10 text-center text-sm text-slate-600">
                  No messages yet. Say hello and ask about the ad.
                </p>
              }
              <ol class="space-y-2">
                @for (message of messages(); track message.id) {
                  <li class="flex" [class.justify-end]="message.mine">
                    <div
                      class="max-w-[85%] rounded-2xl px-3 py-2"
                      [class]="
                        message.mine
                          ? 'rounded-br-sm bg-brand-600 text-white'
                          : 'rounded-bl-sm bg-slate-100 text-slate-900'
                      "
                    >
                      <p class="sr-only">{{ message.mine ? 'You' : personName() }} wrote:</p>
                      <p class="break-words whitespace-pre-wrap">{{ message.body }}</p>
                      <p class="mt-1 text-xs">
                        <time [attr.datetime]="message.createdAt">{{
                          message.createdAt | nepalDate: 'datetime'
                        }}</time>
                      </p>
                    </div>
                  </li>
                }
              </ol>
            </div>

            <div class="mt-1 min-h-6" role="status">
              @if (newBelow()) {
                <button type="button" class="btn btn-secondary" (click)="goToBottom()">
                  New messages
                </button>
              }
              @if (pollFailing()) {
                <p class="text-xs text-slate-600">Cannot refresh right now. Trying again…</p>
              }
            </div>

            @if (canWrite()) {
              <form [formGroup]="form" (ngSubmit)="send()" class="mt-2" novalidate>
                <label for="chat-body" class="sr-only">Your message</label>
                <div class="flex items-end gap-2">
                  <textarea
                    id="chat-body"
                    formControlName="body"
                    rows="2"
                    autocomplete="off"
                    placeholder="Write a message…"
                    class="field-input max-h-40 min-h-12 flex-1 resize-none"
                    aria-describedby="chat-hint chat-body-error"
                    [attr.aria-invalid]="support.errorOf('body') ? 'true' : null"
                    (keydown.enter)="onEnter($event)"
                  ></textarea>
                  <button type="submit" class="btn btn-primary" [disabled]="sending()">
                    {{ sending() ? 'Sending…' : 'Send' }}
                  </button>
                </div>
                <p id="chat-body-error" class="field-error" [hidden]="!support.errorOf('body')">
                  {{ support.errorOf('body') }}
                </p>
                @if (sendError(); as message) {
                  <p
                    class="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
                    role="alert"
                  >
                    {{ message }}
                  </p>
                }
                <p id="chat-hint" class="mt-1 text-xs text-slate-600">
                  Enter sends, Shift+Enter starts a new line. {{ length() }} of
                  {{ maxLength }} characters.
                </p>
              </form>
            } @else {
              <p class="card mt-2 p-3 text-sm text-slate-700" role="status">
                This member can no longer receive messages. You can still read this conversation.
              </p>
            }
          }
        }
      }
    </section>
  `,
})
export class Chat {
  private readonly api = inject(MessagingApi);
  private readonly toasts = inject(Toasts);
  private readonly title = inject(Title);
  private readonly unread = inject(UnreadStore);
  private readonly notifications = inject(NotificationStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  /** Bound from the `:id` route parameter (router input binding). */
  readonly id = input.required<string>();

  protected readonly maxLength = MAX_MESSAGE_LENGTH;
  private readonly attempt = signal(0);

  protected readonly state = signal<State>(LOADING);
  protected readonly conversation = signal<Conversation | null>(null);
  /** Oldest first. */
  protected readonly messages = signal<readonly Message[]>([]);
  protected readonly hasOlder = signal(false);
  protected readonly loadingOlder = signal(false);
  protected readonly sending = signal(false);
  /** Why a message was not sent, when the reason does not belong to the text box itself. */
  protected readonly sendError = signal<string | null>(null);
  /** The last check for new messages failed: say so, and keep trying. */
  protected readonly pollFailing = signal(false);
  /** New messages arrived while the reader was further up. */
  protected readonly newBelow = signal(false);
  /** The other person wrote something the reader has not been shown as read yet: told to the server as soon as the tab is in front. */
  private unseen = false;

  protected readonly form = new FormGroup({
    body: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, notBlank, maxCharacters(MAX_MESSAGE_LENGTH)],
    }),
  });
  protected readonly support = new FormSupport<'body'>(this.form, {
    idPrefix: 'chat',
    host: this.host,
    order: ['body'],
    requiredMessages: { body: 'Write a message first.' },
  });
  private readonly typed = toSignal(this.form.controls.body.valueChanges, { initialValue: '' });
  protected readonly length = computed(() => Array.from(this.typed().trim()).length);

  protected readonly notFound = computed(() => {
    const state = this.state();
    return state.kind === 'error' && state.error.isNotFound;
  });
  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error' ? state.error.message : '';
  });
  protected readonly personName = computed(
    () => this.conversation()?.otherMember.displayName ?? 'Former member',
  );
  protected readonly canWrite = computed(() => this.conversation()?.otherMember.active === true);

  constructor() {
    toObservable(computed(() => ({ id: this.id(), attempt: this.attempt() })))
      .pipe(
        switchMap(({ id }) =>
          forkJoin({ conversation: this.api.get(id), run: this.api.messages(id) }).pipe(
            map((loaded): State => ({ kind: 'ready', ...loaded })),
            catchError((error: unknown) => of<State>({ kind: 'error', error: toApiError(error) })),
            startWith(LOADING),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.apply(state));

    // The open chat asks what arrived. One call at a time, and not while the tab is in the background.
    interval(POLL_INTERVAL_MS)
      .pipe(
        filter(() => this.state().kind === 'ready' && !this.document.hidden),
        exhaustMap(() => this.fetchNewer().pipe(finalize(() => this.markReadIfSeen()))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected retry(): void {
    this.attempt.update((count) => count + 1);
  }

  /** Enter sends; Shift+Enter is a new line; while an input method is composing a character Enter belongs to it. */
  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) {
      return;
    }
    key.preventDefault();
    this.send();
  }

  protected send(): void {
    if (this.sending() || !this.support.attempt()) {
      return;
    }
    const conversationId = this.id();
    this.sending.set(true);
    this.sendError.set(null);
    this.api
      .send(conversationId, this.form.controls.body.value)
      .pipe(finalize(() => this.sending.set(false)))
      .subscribe({
        next: (message) => {
          this.append([message]);
          this.form.reset({ body: '' });
          this.support.submitted.set(false);
          this.scrollToBottom();
        },
        error: (error: unknown) => this.showSendError(toApiError(error)),
      });
  }

  protected loadOlder(): void {
    const first = this.messages().at(0);
    const thread = this.thread()?.nativeElement;
    if (!first || this.loadingOlder()) {
      return;
    }
    this.loadingOlder.set(true);
    this.api
      .messages(this.id(), { before: first.id })
      .pipe(finalize(() => this.loadingOlder.set(false)))
      .subscribe({
        next: (run) => {
          const heightBefore = thread?.scrollHeight ?? 0;
          const known = new Set(this.messages().map((message) => message.id));
          this.messages.update((list) => [
            ...run.content.filter((message) => !known.has(message.id)),
            ...list,
          ]);
          this.hasOlder.set(run.hasMore);
          // Keep the reader where they were: the new rows are above, so move down by their height.
          afterNextRender(
            () => {
              if (thread) {
                thread.scrollTop += thread.scrollHeight - heightBefore;
              }
            },
            { injector: this.injector },
          );
        },
        error: (error: unknown) => this.toasts.error(toApiError(error).message),
      });
  }

  protected onScroll(): void {
    if (this.nearBottom()) {
      this.newBelow.set(false);
    }
  }

  protected goToBottom(): void {
    this.newBelow.set(false);
    this.scrollToBottom();
  }

  private apply(state: State): void {
    this.state.set(state);
    if (state.kind === 'ready') {
      this.conversation.set(state.conversation);
      this.messages.set(state.run.content);
      this.hasOlder.set(state.run.hasMore);
      this.newBelow.set(false);
      this.title.setTitle(`Chat with ${this.personName()} · ResaleMarket`);
      this.scrollToBottom();
      this.unseen = state.conversation.unreadCount > 0 || state.run.content.some(isUnreadFromOther);
      this.markReadIfSeen();
    } else {
      this.conversation.set(null);
      this.messages.set([]);
      this.hasOlder.set(false);
    }
  }

  /**
   * Tells the server the reader has seen what the other person wrote (opening a conversation is what marks it read), and hands the new totals to the
   * number on the Messages icon. Only while the tab is in front: a chat in a background tab has not been seen. A refused call is tried again at
   * the next check, and when the tab comes back to the front.
   */
  protected markReadIfSeen(): void {
    if (!this.unseen || this.document.hidden || this.state().kind !== 'ready') {
      return;
    }
    this.unseen = false;
    this.api.markRead(this.id()).subscribe({
      next: (counts) => {
        this.unread.apply(counts);
        // Opening the chat also marks the conversation's "new message" notification as read, on the server.
        this.notifications.refresh();
      },
      error: () => (this.unseen = true),
    });
  }

  /** What arrived since the last message the chat has (the newest ones when it has none yet), and again while more is waiting. */
  private fetchNewer(): Observable<MessageRun> {
    const id = this.id();
    const next = (): Observable<MessageRun> => {
      const last = this.messages().at(-1);
      return this.api.messages(id, last ? { after: last.id } : {});
    };
    return defer(next).pipe(
      tap((run) => this.append(run.content)),
      expand((run) =>
        run.hasMore && run.content.length > 0
          ? defer(next).pipe(tap((more) => this.append(more.content)))
          : EMPTY,
      ),
      tap(() => this.pollFailing.set(false)),
      // A failed check is not an error to show in the page: say once that it cannot refresh, and ask again at the next beat.
      catchError(() => {
        this.pollFailing.set(true);
        return EMPTY;
      }),
    );
  }

  /** Adds messages the chat does not have yet (the answer to a send and a poll can both carry the same one). */
  private append(incoming: readonly Message[]): void {
    const known = new Set(this.messages().map((message) => message.id));
    const fresh = incoming.filter((message) => !known.has(message.id));
    if (fresh.length === 0) {
      return;
    }
    const follow = this.nearBottom();
    this.messages.update((list) => [...list, ...fresh]);
    if (fresh.some(isUnreadFromOther)) {
      this.unseen = true;
    }
    if (follow || fresh.every((message) => message.mine)) {
      this.scrollToBottom();
    } else {
      this.newBelow.set(true);
    }
  }

  private showSendError(error: ApiError): void {
    if (error.isNotFound) {
      this.state.set({ kind: 'error', error });
    } else if (error.status === 422) {
      // The other person's account is gone: the box makes way for the explanation.
      this.conversation.update((chat) =>
        chat ? { ...chat, otherMember: { ...chat.otherMember, active: false } } : chat,
      );
    } else if (error.code === 'CONFLICT') {
      this.support.showFieldError('body', error.message);
    } else if (!this.support.showServerErrors(error)) {
      this.sendError.set(error.message);
    }
  }

  private nearBottom(): boolean {
    const thread = this.thread()?.nativeElement;
    return (
      !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight <= NEAR_BOTTOM_PX
    );
  }

  private scrollToBottom(): void {
    afterNextRender(
      () => {
        const thread = this.thread()?.nativeElement;
        if (thread) {
          thread.scrollTop = thread.scrollHeight;
        }
      },
      { injector: this.injector },
    );
  }
}

/** Text of only spaces and line breaks is not a message, though `required` accepts it. */
function notBlank(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  return typeof value === 'string' && value !== '' && value.trim() === ''
    ? { required: true }
    : null;
}

/** A message from the other person that the server does not know to have been read yet. */
function isUnreadFromOther(message: Message): boolean {
  return !message.mine && message.readAt === null;
}
