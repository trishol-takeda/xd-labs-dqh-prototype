import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DhFeatureRequestsApi } from './feature-requests-api';
import { DhFeatureRequestsStore } from './feature-requests-store.service';
import { DhFeatureRequest, DhFeatureRequestVoteResult } from './feature-requests.model';
import { DhToasts } from './toasts.service';

function request(id: string, voteCount: number, createdAt: string, hasVoted = false): DhFeatureRequest {
  return { id, title: `Request ${id}`, summary: 'Summary', requestedBy: { displayName: `Sample user ${id}`, isCurrentUser: false }, createdAt, voteCount, hasVoted };
}

/** A promise the test settles by hand, to look at the store while a call is on its way. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const LIST = [request('low', 2, '2026-12-01T10:00:00Z'), request('top', 9, '2026-12-01T10:00:00Z'), request('mid', 5, '2026-12-01T10:00:00Z')];

describe('DhFeatureRequestsStore', () => {
  let api: { list: ReturnType<typeof vi.fn>; setVote: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
  let toasts: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };
  let store: DhFeatureRequestsStore;

  beforeEach(() => {
    api = { list: vi.fn(() => Promise.resolve(LIST)), setVote: vi.fn(), create: vi.fn() };
    toasts = { error: vi.fn(), success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [DhFeatureRequestsStore, { provide: DhFeatureRequestsApi, useValue: api }, { provide: DhToasts, useValue: toasts }],
    });
    store = TestBed.inject(DhFeatureRequestsStore);
  });

  const ids = () => store.items().map((item) => item.id);
  const row = (id: string) => store.items().find((item) => item.id === id);

  it('shows loading until the list answers, then sorts it, most votes first', async () => {
    const pending = store.load();
    expect(store.status()).toBe('loading');
    await pending;
    expect(store.status()).toBe('ready');
    expect(ids()).toEqual(['top', 'mid', 'low']);
  });

  it('reports a failed load, and loads again on retry', async () => {
    api.list.mockReturnValueOnce(Promise.reject(new Error('down')));
    await store.load();
    expect(store.status()).toBe('error');
    await store.load();
    expect(store.status()).toBe('ready');
  });

  it('is empty only once a load has answered with no requests', async () => {
    api.list.mockReturnValueOnce(Promise.resolve([]));
    expect(store.isEmpty()).toBe(false);
    await store.load();
    expect(store.isEmpty()).toBe(true);
  });

  it('counts a +1 at once, keeps the row in place, and takes the service’s total', async () => {
    const answer = deferred<DhFeatureRequestVoteResult>();
    api.setVote.mockReturnValue(answer.promise);
    await store.load();

    const pending = store.toggleVote('low');
    expect(api.setVote).toHaveBeenCalledWith('low', true);
    expect(row('low')).toMatchObject({ voteCount: 3, hasVoted: true });
    expect(store.saving().has('low')).toBe(true);

    answer.resolve({ voteCount: 7, hasVoted: true });
    await pending;
    expect(row('low')).toMatchObject({ voteCount: 7, hasVoted: true });
    expect(store.saving().has('low')).toBe(false);
    // 7 votes would now rank above "mid", but rows do not jump while the page is open.
    expect(ids()).toEqual(['top', 'mid', 'low']);
  });

  it('removes a +1 the same way', async () => {
    api.list.mockReturnValueOnce(Promise.resolve([request('a', 4, '2026-12-01T10:00:00Z', true)]));
    api.setVote.mockReturnValue(Promise.resolve({ voteCount: 3, hasVoted: false }));
    await store.load();
    await store.toggleVote('a');
    expect(api.setVote).toHaveBeenCalledWith('a', false);
    expect(row('a')).toMatchObject({ voteCount: 3, hasVoted: false });
  });

  it('puts the +1 back and says so when the save fails', async () => {
    api.setVote.mockReturnValue(Promise.reject(new Error('down')));
    await store.load();
    await store.toggleVote('mid');
    expect(row('mid')).toMatchObject({ voteCount: 5, hasVoted: false });
    expect(store.saving().size).toBe(0);
    expect(toasts.error).toHaveBeenCalledWith('Your +1 wasn’t saved. Try again.');
  });

  it('ignores a second click while the first is still saving', async () => {
    api.setVote.mockReturnValue(deferred<DhFeatureRequestVoteResult>().promise);
    await store.load();
    void store.toggleVote('mid');
    void store.toggleVote('mid');
    expect(api.setVote).toHaveBeenCalledTimes(1);
    expect(row('mid')).toMatchObject({ voteCount: 6, hasVoted: true });
  });

  it('places a new request where the sort would put it', async () => {
    await store.load();
    store.add(request('new', 1, '2026-12-09T10:00:00Z', true));
    expect(ids()).toEqual(['top', 'mid', 'low', 'new']);
    store.add(request('newer-5', 5, '2026-12-09T11:00:00Z', true));
    expect(ids()).toEqual(['top', 'newer-5', 'mid', 'low', 'new']);
  });

  it('shows the list after adding the first request to an empty one', async () => {
    api.list.mockReturnValueOnce(Promise.resolve([]));
    await store.load();
    store.add(request('first', 1, '2026-12-09T10:00:00Z', true));
    expect(store.isEmpty()).toBe(false);
    expect(ids()).toEqual(['first']);
  });

  it('keeps only the newest of two overlapping loads', async () => {
    const slow = deferred<DhFeatureRequest[]>();
    api.list.mockReturnValueOnce(slow.promise);
    const first = store.load();
    await store.load();
    slow.resolve([request('stale', 1, '2026-12-01T10:00:00Z')]);
    await first;
    expect(ids()).toEqual(['top', 'mid', 'low']);
  });
});
