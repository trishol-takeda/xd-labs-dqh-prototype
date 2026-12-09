import { describe, expect, it } from 'vitest';
import { DhFeatureRequest, DhFeatureRequestVoteResult } from './feature-requests.model';
import {
  DH_FEATURE_REQUESTS_DEMO_IDENTITY,
  DH_FEATURE_REQUESTS_STORAGE_KEY,
  DhFeatureRequestsIdentity,
  DhFeatureRequestsMockBackend,
  DhFeatureRequestsState,
  DhFeatureRequestsStorage,
  featureRequestsSeed,
} from './feature-requests.mock-backend';

const ALEX: DhFeatureRequestsIdentity = { userId: 'user-alex', displayName: 'Sample user Alex' };
const SAM: DhFeatureRequestsIdentity = { userId: 'user-sam', displayName: 'Sample user Sam' };
const EMPTY: DhFeatureRequestsState = { requests: [], votes: [] };

function memoryStorage(): DhFeatureRequestsStorage {
  const map = new Map<string, string>();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}

/** Two backends over one store, as two signed-in people sharing a service. */
function setup(seed: DhFeatureRequestsState = EMPTY) {
  const storage = memoryStorage();
  let clock = Date.parse('2026-12-09T10:00:00Z');
  let ids = 0;
  const make = (who: DhFeatureRequestsIdentity) =>
    new DhFeatureRequestsMockBackend({ storage, identity: () => who, now: () => new Date((clock += 60_000)), newId: () => `id-${++ids}`, seed });
  return { storage, alex: make(ALEX), sam: make(SAM) };
}

const list = (backend: DhFeatureRequestsMockBackend) => backend.list().body as DhFeatureRequest[];

describe('DhFeatureRequestsMockBackend', () => {
  it('creates a request with the creator’s vote already counted', () => {
    const { alex } = setup();
    const response = alex.create({ title: '  Export to slides ', summary: ' For monthly reviews. ' });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      title: 'Export to slides',
      summary: 'For monthly reviews.',
      requestedBy: { displayName: 'Sample user Alex', isCurrentUser: true },
      voteCount: 1,
      hasVoted: true,
    });
  });

  it('takes the requester from the session, never from the body', () => {
    const { alex, sam } = setup();
    alex.create({ title: 'T', summary: 'S', createdById: SAM.userId, createdByName: 'Someone else', displayName: 'X' });
    const [seenBySam] = list(sam);
    expect(seenBySam?.requestedBy).toEqual({ displayName: 'Sample user Alex', isCurrentUser: false });
    expect(seenBySam?.hasVoted).toBe(false);
  });

  it('answers 400 with the dialog’s field messages', () => {
    const { alex } = setup();
    expect(alex.create({ title: ' ', summary: 'x'.repeat(2001) })).toEqual({
      status: 400,
      body: { message: 'The request is not valid.', fieldErrors: { title: 'Enter a title.', summary: 'Keep the summary under 2000 characters.' } },
    });
    expect(alex.create(null).status).toBe(400);
    expect(list(alex)).toEqual([]);
  });

  it('counts one vote per user per request, and vote is idempotent', () => {
    const { alex, sam } = setup();
    const { id } = alex.create({ title: 'T', summary: 'S' }).body as DhFeatureRequest;
    expect(sam.vote(id).body).toEqual({ voteCount: 2, hasVoted: true });
    expect(sam.vote(id).body).toEqual({ voteCount: 2, hasVoted: true });
    expect(alex.vote(id).body).toEqual({ voteCount: 2, hasVoted: true });
  });

  it('removes only the caller’s vote, and unvote is idempotent', () => {
    const { alex, sam } = setup();
    const { id } = alex.create({ title: 'T', summary: 'S' }).body as DhFeatureRequest;
    sam.vote(id);
    expect(alex.unvote(id).body).toEqual({ voteCount: 1, hasVoted: false });
    expect(alex.unvote(id).body).toEqual({ voteCount: 1, hasVoted: false });
    expect((list(sam)[0] as DhFeatureRequest).hasVoted).toBe(true);
    expect((list(alex)[0] as DhFeatureRequest).hasVoted).toBe(false);
  });

  it('answers 404 for an unknown request', () => {
    const { alex } = setup();
    expect(alex.vote('missing').status).toBe(404);
    expect(alex.unvote('missing').status).toBe(404);
  });

  it('lists by votes, newest first on a tie', () => {
    const { alex, sam } = setup();
    const first = alex.create({ title: 'First', summary: 'S' }).body as DhFeatureRequest;
    alex.create({ title: 'Second', summary: 'S' });
    const third = alex.create({ title: 'Third', summary: 'S' }).body as DhFeatureRequest;
    sam.vote(first.id);
    expect(list(alex).map((item) => item.title)).toEqual(['First', 'Third', 'Second']);
    sam.vote(third.id);
    expect(list(alex).map((item) => item.title)).toEqual(['Third', 'First', 'Second']);
  });

  it('keeps its state in storage, so a new backend (a reload) sees the same votes', () => {
    const { storage, alex } = setup();
    const { id } = alex.create({ title: 'T', summary: 'S' }).body as DhFeatureRequest;
    const reloaded = new DhFeatureRequestsMockBackend({ storage, identity: () => SAM, seed: EMPTY });
    expect((reloaded.vote(id).body as DhFeatureRequestVoteResult).voteCount).toBe(2);
    expect(storage.getItem(DH_FEATURE_REQUESTS_STORAGE_KEY)).toContain('"requestId":"id-1"');
  });

  it('starts from the sample data, and recovers from a damaged entry', () => {
    const { storage, alex } = setup(featureRequestsSeed());
    storage.setItem(DH_FEATURE_REQUESTS_STORAGE_KEY, '{not json');
    expect(list(alex)).toHaveLength(6);
  });
});

describe('featureRequestsSeed', () => {
  it('holds six sample requests with varied totals and no real names', () => {
    const backend = new DhFeatureRequestsMockBackend({ storage: memoryStorage(), identity: () => DH_FEATURE_REQUESTS_DEMO_IDENTITY, seed: featureRequestsSeed() });
    const items = list(backend);
    expect(items.map((item) => item.voteCount)).toEqual([24, 17, 11, 9, 5, 2]);
    expect(items.every((item) => item.requestedBy.displayName.startsWith('Sample user'))).toBe(true);
    expect(items.every((item) => item.summary.startsWith('Sample request.'))).toBe(true);
    expect(items.filter((item) => item.hasVoted).map((item) => item.voteCount)).toEqual([24, 9]);
  });
});
