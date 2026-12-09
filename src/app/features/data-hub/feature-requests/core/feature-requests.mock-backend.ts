import { DhFeatureRequest, DhFeatureRequestErrorBody, DhFeatureRequestVoteResult } from './feature-requests.model';
import { sortFeatureRequests, validateFeatureRequest } from './feature-requests.util';

/**
 * Stand-in for the feature-requests service: the prototype has no backend or database. It keeps the
 * service's contract so a real one can replace it without touching the UI: identity comes from the
 * session (never the body), creating a request also casts its creator's vote, one vote per user per
 * request, vote and unvote are idempotent, and the list is sorted by the service.
 */

/** A stored request; `voteCount` is derived from the votes, never stored. */
export interface DhStoredFeatureRequest {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly createdById: string;
  readonly createdByName: string;
  readonly createdAt: string;
}

export interface DhStoredFeatureRequestVote {
  readonly requestId: string;
  readonly userId: string;
  readonly createdAt: string;
}

export interface DhFeatureRequestsState {
  readonly requests: readonly DhStoredFeatureRequest[];
  readonly votes: readonly DhStoredFeatureRequestVote[];
}

/** The signed-in user, as the session (not the request) knows them. */
export interface DhFeatureRequestsIdentity {
  readonly userId: string;
  readonly displayName: string;
}

/** Where the state is kept between visits; `localStorage` in the app, a map in tests. */
export interface DhFeatureRequestsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DhMockResponse<T> {
  readonly status: number;
  readonly body: T | DhFeatureRequestErrorBody;
}

export interface DhFeatureRequestsMockOptions {
  readonly storage: DhFeatureRequestsStorage;
  readonly identity: () => DhFeatureRequestsIdentity;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly seed?: DhFeatureRequestsState;
}

export const DH_FEATURE_REQUESTS_STORAGE_KEY = 'dh.feature-requests.v1';

/** The prototype has no sign-in; this stands in for the session's user. */
export const DH_FEATURE_REQUESTS_DEMO_IDENTITY: DhFeatureRequestsIdentity = {
  userId: 'sample-user-you',
  displayName: 'Sample user (you)',
};

export class DhFeatureRequestsMockBackend {
  private readonly storage: DhFeatureRequestsStorage;
  private readonly identity: () => DhFeatureRequestsIdentity;
  private readonly now: () => Date;
  private readonly newId: () => string;
  private readonly seed: DhFeatureRequestsState;

  constructor(options: DhFeatureRequestsMockOptions) {
    this.storage = options.storage;
    this.identity = options.identity;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID());
    this.seed = options.seed ?? featureRequestsSeed();
  }

  /** Every request, most votes first. */
  list(): DhMockResponse<DhFeatureRequest[]> {
    const state = this.read();
    const { userId } = this.identity();
    return { status: 200, body: sortFeatureRequests(state.requests.map((request) => this.toItem(state, request, userId))) };
  }

  /** Creates a request; the creator's +1 is counted in the same write. */
  create(body: unknown): DhMockResponse<DhFeatureRequest> {
    const draft = (body ?? {}) as { title?: unknown; summary?: unknown };
    const validation = validateFeatureRequest({
      title: typeof draft.title === 'string' ? draft.title : '',
      summary: typeof draft.summary === 'string' ? draft.summary : '',
    });
    if (!validation.valid) {
      return { status: 400, body: { message: 'The request is not valid.', fieldErrors: validation.errors } };
    }
    const { userId, displayName } = this.identity();
    const createdAt = this.now().toISOString();
    const request: DhStoredFeatureRequest = {
      id: this.newId(),
      ...validation.value,
      createdById: userId,
      createdByName: displayName,
      createdAt,
    };
    const state = this.read();
    // One write holds the request and its creator's vote, as one transaction would.
    const next: DhFeatureRequestsState = {
      requests: [...state.requests, request],
      votes: [...state.votes, { requestId: request.id, userId, createdAt }],
    };
    this.write(next);
    return { status: 201, body: this.toItem(next, request, userId) };
  }

  /** Adds the user's vote; a second call changes nothing. */
  vote(requestId: string): DhMockResponse<DhFeatureRequestVoteResult> {
    return this.setVote(requestId, true);
  }

  /** Removes the user's vote; a second call changes nothing. */
  unvote(requestId: string): DhMockResponse<DhFeatureRequestVoteResult> {
    return this.setVote(requestId, false);
  }

  private setVote(requestId: string, voted: boolean): DhMockResponse<DhFeatureRequestVoteResult> {
    const state = this.read();
    if (!state.requests.some((request) => request.id === requestId)) {
      return { status: 404, body: { message: 'Feature request not found.' } };
    }
    const { userId } = this.identity();
    const has = state.votes.some((vote) => vote.requestId === requestId && vote.userId === userId);
    let votes = state.votes;
    if (voted && !has) {
      votes = [...votes, { requestId, userId, createdAt: this.now().toISOString() }];
    } else if (!voted && has) {
      votes = votes.filter((vote) => !(vote.requestId === requestId && vote.userId === userId));
    }
    if (votes !== state.votes) this.write({ ...state, votes });
    return { status: 200, body: { voteCount: votes.filter((vote) => vote.requestId === requestId).length, hasVoted: voted } };
  }

  private toItem(state: DhFeatureRequestsState, request: DhStoredFeatureRequest, userId: string): DhFeatureRequest {
    const votes = state.votes.filter((vote) => vote.requestId === request.id);
    return {
      id: request.id,
      title: request.title,
      summary: request.summary,
      requestedBy: { displayName: request.createdByName, isCurrentUser: request.createdById === userId },
      createdAt: request.createdAt,
      voteCount: votes.length,
      hasVoted: votes.some((vote) => vote.userId === userId),
    };
  }

  private read(): DhFeatureRequestsState {
    const raw = this.storage.getItem(DH_FEATURE_REQUESTS_STORAGE_KEY);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as DhFeatureRequestsState;
        if (Array.isArray(parsed.requests) && Array.isArray(parsed.votes)) return parsed;
      } catch {
        // A damaged entry falls back to the sample data below.
      }
    }
    this.write(this.seed);
    return this.seed;
  }

  private write(state: DhFeatureRequestsState): void {
    this.storage.setItem(DH_FEATURE_REQUESTS_STORAGE_KEY, JSON.stringify(state));
  }
}

/**
 * Sample data: six clearly-sample requests, no real names, with varied totals.
 * The demo user has +1'd two of them, so both button states show.
 */
export function featureRequestsSeed(): DhFeatureRequestsState {
  const samples: readonly { title: string; summary: string; by: number; day: string; votes: number; you: boolean }[] = [
    {
      title: 'Export a product’s quality and rules to Excel',
      summary:
        'Sample request. I share rule results with site teams who do not use Data Hub; an Excel export of a data product’s score and failing rules would save copying them by hand.',
      by: 1,
      day: '2026-12-02T09:20:00Z',
      votes: 24,
      you: true,
    },
    {
      title: 'Site filter on the data product page',
      summary: 'Sample request. Let me narrow a data product’s rules and tables to one manufacturing site, so a site lead sees only what they own.',
      by: 2,
      day: '2026-12-03T14:05:00Z',
      votes: 17,
      you: false,
    },
    {
      title: 'Show who changed a rule and when',
      summary: 'Sample request. When a rule’s threshold changes, the score moves; I need the author and date of each change to explain it in reviews.',
      by: 3,
      day: '2026-12-05T11:40:00Z',
      votes: 11,
      you: false,
    },
    {
      title: 'Group My Data by project',
      summary: 'Sample request. I follow tables for three projects; grouping them in My Data would keep each project’s health in one place.',
      by: 4,
      day: '2026-12-04T08:15:00Z',
      votes: 9,
      you: true,
    },
    {
      title: 'Ask Data Hub about a table by its catalog name',
      summary: 'Sample request. I know tables by their catalog.schema.table name; Ask Data Hub should accept that and answer about the right table.',
      by: 5,
      day: '2026-12-08T16:30:00Z',
      votes: 5,
      you: false,
    },
    {
      title: 'Compare two runs side by side',
      summary: 'Sample request. Put this week’s run next to last week’s for one data product, so I can see which rules changed result.',
      by: 6,
      day: '2026-12-08T10:00:00Z',
      votes: 2,
      you: false,
    },
  ];
  const requests: DhStoredFeatureRequest[] = [];
  const votes: DhStoredFeatureRequestVote[] = [];
  samples.forEach((sample, index) => {
    const id = `sample-request-${index + 1}`;
    const creator = `sample-user-${sample.by}`;
    requests.push({ id, title: sample.title, summary: sample.summary, createdById: creator, createdByName: `Sample user ${sample.by}`, createdAt: sample.day });
    // The creator's own vote, then other sample voters, then the demo user where marked.
    const voters = [creator];
    for (let n = 100; voters.length < sample.votes - (sample.you ? 1 : 0); n++) voters.push(`sample-voter-${n}`);
    if (sample.you) voters.push(DH_FEATURE_REQUESTS_DEMO_IDENTITY.userId);
    for (const userId of voters) votes.push({ requestId: id, userId, createdAt: sample.day });
  });
  return { requests, votes };
}
