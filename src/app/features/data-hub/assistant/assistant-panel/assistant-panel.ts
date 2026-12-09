import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { Skeleton } from '../../../../ui/skeleton/skeleton';
import { DataHubStore } from '../../core/data-hub-store.service';
import { DataHubUi } from '../../core/data-hub-ui.service';
import { AssistantAnswer } from '../assistant-answer/assistant-answer';
import { DhAssistantMessage } from '../core/assistant.model';
import { DH_ASSISTANT_SUGGESTIONS, DH_ASSISTANT_THINKING_MS, DhAssistantEstate, answerQuestion, formatRun, matchQuestion, workingLabel } from '../core/assistant.util';

const ASK_BUTTON = '[data-testid="dh-ask-button"]';

/**
 * Ask Data Hub: the right-hand panel the shell shows while `DataHubUi.assistantOpen()` is true.
 * A simulated preview: answers are worked out in the browser from the synthetic estate (see assistant.util),
 * after a short "thinking" delay. Three states: the greeting with starter questions, working on an answer
 * (Stop offered), and the answer card. Escape or Close shuts it and puts focus back on "Ask Data Hub".
 */
@Component({
  selector: 'app-dh-assistant-panel',
  imports: [Icon, Skeleton, AssistantAnswer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assistant-panel.html',
  styleUrl: './assistant-panel.css',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class AssistantPanel {
  protected readonly ui = inject(DataHubUi);
  private readonly store = inject(DataHubStore);
  private readonly injector = inject(Injector);

  private readonly input = viewChild.required<ElementRef<HTMLTextAreaElement>>('input');
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly suggestions = DH_ASSISTANT_SUGGESTIONS;
  protected readonly draft = signal('');
  protected readonly messages = signal<readonly DhAssistantMessage[]>([]);
  /** What the screen reader hears: "Thinking…", then the answer's first sentence. */
  protected readonly announcement = signal('');
  protected readonly pending = computed(() => this.messages().some((m) => m.role === 'assistant' && m.status === 'pending'));
  protected readonly isEmpty = computed(() => this.messages().length === 0);
  protected readonly runLabel = computed(() => {
    const at = this.store.lastRunAt();
    return at ? formatRun(at) : null;
  });
  protected readonly skeletonWidths = ['100%', '92%', '64%'];

  private nextId = 1;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Where focus was when the panel opened, for when the Ask button is not on the page (detail pages). */
  private readonly opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  constructor() {
    afterNextRender(() => this.input().nativeElement.focus());

    // "Ask about this" links set a question before opening: ask it at once, then clear it.
    effect(() => {
      const question = this.ui.pendingQuestion();
      if (question === null) return;
      untracked(() => {
        this.ui.pendingQuestion.set(null);
        this.ask(question);
      });
    });

    // Keep the newest message in view.
    effect(() => {
      this.messages();
      afterNextRender(
        () => {
          const el = this.scroller().nativeElement;
          el.scrollTop = el.scrollHeight;
        },
        { injector: this.injector },
      );
    });

    inject(DestroyRef).onDestroy(() => this.clearTimer());
  }

  protected ask(question: string): void {
    const text = question.trim();
    if (!text || this.pending()) return;
    const label = workingLabel(matchQuestion(text, this.estate()));
    const pendingId = this.nextId + 1;
    this.messages.update((list) => [...list, { id: this.nextId, role: 'user', text }, { id: pendingId, role: 'assistant', status: 'pending', workingLabel: label }]);
    this.nextId += 2;
    this.announcement.set(label);
    this.timer = setTimeout(() => {
      this.timer = null;
      const answer = answerQuestion(text, this.estate(), this.store.status());
      this.replace(pendingId, { id: pendingId, role: 'assistant', status: 'answered', answer });
      this.announcement.set(`Answer: ${answer.summary}`);
    }, DH_ASSISTANT_THINKING_MS);
  }

  protected send(event?: Event): void {
    event?.preventDefault();
    if (this.pending()) return;
    const text = this.draft().trim();
    if (!text) return;
    this.ask(text);
    this.draft.set('');
  }

  protected onDraft(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  /** Enter sends; Shift+Enter keeps the new line. */
  protected onEnter(event: Event): void {
    if (event instanceof KeyboardEvent && !event.shiftKey && !event.isComposing) this.send(event);
  }

  protected stop(): void {
    const pending = this.messages().find((m) => m.role === 'assistant' && m.status === 'pending');
    this.clearTimer();
    if (pending) this.replace(pending.id, { id: pending.id, role: 'assistant', status: 'stopped' });
    this.announcement.set('Stopped.');
    this.input().nativeElement.focus();
  }

  protected clear(): void {
    this.clearTimer();
    this.messages.set([]);
    this.announcement.set('Conversation cleared.');
    this.input().nativeElement.focus();
  }

  protected close(): void {
    this.clearTimer();
    this.ui.closeAssistant();
    const target = document.querySelector<HTMLElement>(ASK_BUTTON) ?? (this.opener?.isConnected ? this.opener : null);
    target?.focus();
  }

  protected onEscape(event: Event): void {
    event.preventDefault();
    this.close();
  }

  private estate(): DhAssistantEstate {
    return {
      lastRunAt: this.store.lastRunAt() ?? '',
      domains: this.store.domains(),
      products: this.store.products(),
      tables: this.store.tables(),
      pipelines: this.store.pipelines(),
      maturity: this.store.maturity(),
      maturityCapabilities: this.store.maturityCapabilities(),
    };
  }

  private replace(id: number, next: DhAssistantMessage): void {
    this.messages.update((list) => list.map((m) => (m.id === id ? next : m)));
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
