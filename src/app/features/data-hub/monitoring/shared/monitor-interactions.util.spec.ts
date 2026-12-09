import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { MONITOR_INTERACTIONS_KEY, MonitorInteractionsService, interactionKey, parseInteractions } from './monitor-interactions.service';

describe('parseInteractions', () => {
  it('returns an empty state for missing or broken storage', () => {
    const empty = { pinned: [], subscribed: [], acknowledged: {} };
    expect(parseInteractions(null)).toEqual(empty);
    expect(parseInteractions('not json')).toEqual(empty);
    expect(parseInteractions('42')).toEqual(empty);
  });

  it('keeps only well-formed entries', () => {
    expect(parseInteractions(JSON.stringify({ pinned: ['a', 1], subscribed: 'x', acknowledged: { k: 't', n: 3 } }))).toEqual({
      pinned: ['a'],
      subscribed: [],
      acknowledged: { k: 't' },
    });
  });
});

describe('MonitorInteractionsService (simulated, local only)', () => {
  beforeEach(() => {
    globalThis.localStorage?.removeItem(MONITOR_INTERACTIONS_KEY);
    TestBed.resetTestingModule();
  });

  it('pins, subscribes and acknowledges per kind, and persists under a dh. key', () => {
    const svc = TestBed.inject(MonitorInteractionsService);
    svc.togglePin('pipeline', 'p1');
    svc.toggleSubscription('table', 't1');
    svc.acknowledge('pipeline', 'p1', '2026-12-09T00:00:00Z');

    expect(svc.isPinned('pipeline', 'p1')).toBe(true);
    expect(svc.isPinned('table', 'p1')).toBe(false);
    expect([...svc.pinnedIds('pipeline')]).toEqual(['p1']);
    expect(svc.isSubscribed('table', 't1')).toBe(true);
    expect(svc.isAcknowledged('pipeline', 'p1', '2026-12-09T00:00:00Z')).toBe(true);
    expect(svc.isAcknowledged('pipeline', 'p1', '2026-12-10T00:00:00Z')).toBe(false);
    expect(MONITOR_INTERACTIONS_KEY.startsWith('dh.')).toBe(true);
    if (globalThis.localStorage) {
      expect(parseInteractions(globalThis.localStorage.getItem(MONITOR_INTERACTIONS_KEY)).pinned).toEqual([interactionKey('pipeline', 'p1')]);
    }

    svc.togglePin('pipeline', 'p1');
    expect(svc.isPinned('pipeline', 'p1')).toBe(false);
  });
});
