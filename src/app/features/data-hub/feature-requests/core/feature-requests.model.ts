/** Who asked for a request, as the list shows it. */
export interface DhFeatureRequester {
  readonly displayName: string;
  /** The signed-in user's own request: the list says "you" instead of the name. */
  readonly isCurrentUser: boolean;
}

/** One row of the list (`GET /api/feature-requests` in the real service). */
export interface DhFeatureRequest {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly requestedBy: DhFeatureRequester;
  /** ISO 8601, UTC. */
  readonly createdAt: string;
  readonly voteCount: number;
  /** Whether the signed-in user has +1'd it. */
  readonly hasVoted: boolean;
}

/** Answer of a vote or unvote. */
export interface DhFeatureRequestVoteResult {
  readonly voteCount: number;
  readonly hasVoted: boolean;
}

/** What the dialog sends. Identity never travels in it: the service takes it from the session. */
export interface DhFeatureRequestDraft {
  readonly title: string;
  readonly summary: string;
}

/** Field messages of a `400`, worded as the dialog shows them. */
export interface DhFeatureRequestFieldErrors {
  readonly title?: string;
  readonly summary?: string;
}

/** Body of an error answer. */
export interface DhFeatureRequestErrorBody {
  readonly message: string;
  readonly fieldErrors?: DhFeatureRequestFieldErrors;
}
