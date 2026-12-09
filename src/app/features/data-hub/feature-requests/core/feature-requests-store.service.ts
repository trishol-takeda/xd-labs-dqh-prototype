import { Injectable, computed, inject, signal } from '@angular/core';
import { DhFeatureRequestsApi } from './feature-requests-api';
import { DhFeatureRequest } from './feature-requests.model';
import { DH_FEATURE_REQUESTS_COPY, compareFeatureRequests, sortFeatureRequests } from './feature-requests.util';
import { DhToasts } from './toasts.service';

export type DhFeatureRequestsStatus = 'loading' | 'ready' | 'error';

/**
 * State of the Feature requests page. The list is sorted once per load and then keeps its order while
 * the user +1s, so rows never jump under the pointer; the next load re-sorts. The page calls `load()`
 * on every visit, so a visit never shows a stale order.
 */
@Injectable({ providedIn: 'root' })
export class DhFeatureRequestsStore {
  private readonly api = inject(DhFeatureRequestsApi);
  private readonly toasts = inject(DhToasts);

  private readonly statusSignal = signal<DhFeatureRequestsStatus>('loading');
  private readonly itemsSignal = signal<readonly DhFeatureRequest[]>([]);
  private readonly savingSignal = signal<ReadonlySet<string>>(new Set());
  private loadSeq = 0;

  readonly status = this.statusSignal.asReadonly();
  readonly items = this.itemsSignal.asReadonly();
  /** Requests whose +1 is on its way to the service; a second click waits for it. */
  readonly saving = this.savingSignal.asReadonly();
  readonly isEmpty = computed(() => this.statusSignal() === 'ready' && this.itemsSignal().length === 0);

  async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.statusSignal.set('loading');
    try {
      const items = await this.api.list();
      if (seq !== this.loadSeq) return;
      this.itemsSignal.set(sortFeatureRequests(items));
      this.statusSignal.set('ready');
    } catch {
      if (seq === this.loadSeq) this.statusSignal.set('error');
    }
  }

  /** Flips the user's +1 at once, then confirms it with the service or puts it back. */
  async toggleVote(id: string): Promise<void> {
    const before = this.itemsSignal().find((item) => item.id === id);
    if (before === undefined || this.savingSignal().has(id)) return;
    const voted = !before.hasVoted;
    this.patch(id, { hasVoted: voted, voteCount: Math.max(0, before.voteCount + (voted ? 1 : -1)) });
    this.setSaving(id, true);
    try {
      const result = await this.api.setVote(id, voted);
      this.patch(id, result);
    } catch {
      this.patch(id, { hasVoted: before.hasVoted, voteCount: before.voteCount });
      this.toasts.error(DH_FEATURE_REQUESTS_COPY.voteError);
    } finally {
      this.setSaving(id, false);
    }
  }

  /** Puts a just-created request where the sort would place it among the rows as shown. */
  add(request: DhFeatureRequest): void {
    const items = this.itemsSignal().filter((item) => item.id !== request.id);
    const at = items.findIndex((item) => compareFeatureRequests(request, item) < 0);
    const next = [...items];
    next.splice(at === -1 ? next.length : at, 0, request);
    this.itemsSignal.set(next);
    this.statusSignal.set('ready');
  }

  private patch(id: string, change: Partial<DhFeatureRequest>): void {
    this.itemsSignal.update((items) => items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }

  private setSaving(id: string, saving: boolean): void {
    this.savingSignal.update((current) => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
