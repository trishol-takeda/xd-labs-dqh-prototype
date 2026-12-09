import { Injectable, computed, signal } from '@angular/core';

/**
 * Pin, subscribe and acknowledge on the monitors. SIMULATED: nothing is sent anywhere, no alert is ever
 * delivered; choices are kept in this browser only (localStorage) so the prototype remembers them.
 */
export const MONITOR_INTERACTIONS_KEY = 'dh.monitoring.interactions';

export type MonitorKind = 'pipeline' | 'table';

export interface MonitorInteractions {
  readonly pinned: readonly string[];
  readonly subscribed: readonly string[];
  /** Acknowledged item id → the run/load timestamp it was acknowledged for. */
  readonly acknowledged: Readonly<Record<string, string>>;
}

const EMPTY: MonitorInteractions = { pinned: [], subscribed: [], acknowledged: {} };

export const interactionKey = (kind: MonitorKind, id: string): string => `${kind}:${id}`;

export function parseInteractions(raw: string | null): MonitorInteractions {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<MonitorInteractions> | null;
    if (!v || typeof v !== 'object') return EMPTY;
    const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
    const ack = v.acknowledged && typeof v.acknowledged === 'object' ? v.acknowledged : {};
    return {
      pinned: strings(v.pinned),
      subscribed: strings(v.subscribed),
      acknowledged: Object.fromEntries(Object.entries(ack).filter(([, s]) => typeof s === 'string')),
    };
  } catch {
    return EMPTY;
  }
}

@Injectable({ providedIn: 'root' })
export class MonitorInteractionsService {
  private readonly state = signal<MonitorInteractions>(parseInteractions(this.read()));

  readonly pinned = computed(() => new Set(this.state().pinned));
  readonly subscribed = computed(() => new Set(this.state().subscribed));
  readonly acknowledged = computed(() => this.state().acknowledged);

  /** Ids (without the kind prefix) pinned for one monitor. */
  pinnedIds(kind: MonitorKind): ReadonlySet<string> {
    const prefix = `${kind}:`;
    return new Set(this.state().pinned.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)));
  }

  isPinned(kind: MonitorKind, id: string): boolean {
    return this.pinned().has(interactionKey(kind, id));
  }

  isSubscribed(kind: MonitorKind, id: string): boolean {
    return this.subscribed().has(interactionKey(kind, id));
  }

  /** True when this exact occurrence (run or load timestamp) was acknowledged. */
  isAcknowledged(kind: MonitorKind, id: string, occurrence: string): boolean {
    return this.acknowledged()[interactionKey(kind, id)] === occurrence;
  }

  togglePin(kind: MonitorKind, id: string): void {
    const key = interactionKey(kind, id);
    this.update((s) => ({ ...s, pinned: s.pinned.includes(key) ? s.pinned.filter((k) => k !== key) : [...s.pinned, key] }));
  }

  toggleSubscription(kind: MonitorKind, id: string): void {
    const key = interactionKey(kind, id);
    this.update((s) => ({ ...s, subscribed: s.subscribed.includes(key) ? s.subscribed.filter((k) => k !== key) : [...s.subscribed, key] }));
  }

  acknowledge(kind: MonitorKind, id: string, occurrence: string): void {
    this.update((s) => ({ ...s, acknowledged: { ...s.acknowledged, [interactionKey(kind, id)]: occurrence } }));
  }

  private update(fn: (s: MonitorInteractions) => MonitorInteractions): void {
    this.state.update(fn);
    try {
      globalThis.localStorage?.setItem(MONITOR_INTERACTIONS_KEY, JSON.stringify(this.state()));
    } catch {
      // Storage may be unavailable (private mode); the choice still holds for this session.
    }
  }

  private read(): string | null {
    try {
      return globalThis.localStorage?.getItem(MONITOR_INTERACTIONS_KEY) ?? null;
    } catch {
      return null;
    }
  }
}
