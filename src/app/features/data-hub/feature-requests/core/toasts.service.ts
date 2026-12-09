import { Injectable, signal } from '@angular/core';

export type DhToastKind = 'success' | 'error';

export interface DhToast {
  readonly id: number;
  readonly kind: DhToastKind;
  readonly text: string;
}

/** How long a toast stays before it goes on its own. */
export const DH_TOAST_MS = 6000;

/** Short confirmations and failures, shown by `<app-dh-toast-region>` and read out by its live regions. */
@Injectable({ providedIn: 'root' })
export class DhToasts {
  private readonly items = signal<readonly DhToast[]>([]);
  private nextId = 1;

  readonly toasts = this.items.asReadonly();

  success(text: string): void {
    this.push('success', text);
  }

  error(text: string): void {
    this.push('error', text);
  }

  dismiss(id: number): void {
    this.items.update((items) => items.filter((t) => t.id !== id));
  }

  private push(kind: DhToastKind, text: string): void {
    const id = this.nextId++;
    // At most three at a time; the oldest goes first.
    this.items.update((items) => [...items.slice(-2), { id, kind, text }]);
    setTimeout(() => this.dismiss(id), DH_TOAST_MS);
  }
}
