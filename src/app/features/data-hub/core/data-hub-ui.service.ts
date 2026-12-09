import { Injectable, signal } from '@angular/core';

/** UI state shared by the Data Hub shell and its screens. */
@Injectable({ providedIn: 'root' })
export class DataHubUi {
  /** Whether the Ask Data Hub panel is open. */
  readonly assistantOpen = signal(false);
  /** A question to ask as soon as the panel opens (set by "Ask about this" links). */
  readonly pendingQuestion = signal<string | null>(null);

  openAssistant(question?: string): void {
    if (question) this.pendingQuestion.set(question);
    this.assistantOpen.set(true);
  }

  closeAssistant(): void {
    this.assistantOpen.set(false);
  }

  toggleAssistant(): void {
    this.assistantOpen.update((v) => !v);
  }
}
