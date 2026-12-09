import { DhFeatureRequest, DhFeatureRequestDraft, DhFeatureRequestFieldErrors } from './feature-requests.model';

export const DH_FEATURE_REQUEST_TITLE_MAX = 120;
export const DH_FEATURE_REQUEST_SUMMARY_MAX = 2000;

/** Every user-facing string of the feature, in one place. */
export const DH_FEATURE_REQUESTS_COPY = {
  headerLink: 'Feature requests',
  heading: 'Feature requests',
  subheading: '+1 the ones you need, or add your own.',
  requestButton: 'Request a feature',
  columnTotal: 'Total',
  columnRequest: 'Request · most votes first',
  columnVote: 'Your +1',
  vote: 'vote',
  votes: 'votes',
  voteAdd: '+1',
  voteAdded: 'You +1’d',
  voteAddLabel: 'Add your +1',
  voteRemoveLabel: 'Remove your +1',
  emptyTitle: 'No requests yet',
  emptyText: 'Be the first to ask for something.',
  loadError: 'Feature requests couldn’t load. Try again.',
  retry: 'Try again',
  voteError: 'Your +1 wasn’t saved. Try again.',
  dialogTitle: 'Request a feature',
  titleLabel: 'Title',
  summaryLabel: 'Summary',
  summaryHelp: 'Say what you need and why. The title is what people see in the list.',
  identityHelp: 'This preview has no sign-in: you appear as a sample user. Add puts your request in the list with your +1 counted.',
  cancel: 'Cancel',
  add: 'Add',
  titleRequired: 'Enter a title.',
  summaryRequired: 'Enter a summary.',
  titleTooLong: `Keep the title under ${DH_FEATURE_REQUEST_TITLE_MAX} characters.`,
  summaryTooLong: `Keep the summary under ${DH_FEATURE_REQUEST_SUMMARY_MAX} characters.`,
  submitError: 'Your request wasn’t saved. Try again.',
  added: 'Request added. Your +1 is counted.',
  you: 'you',
  today: 'Today',
} as const;

/** A trimmed draft and the messages for any field that fails, shared by the dialog and the mock service. */
export interface DhFeatureRequestValidation {
  readonly value: DhFeatureRequestDraft;
  readonly errors: DhFeatureRequestFieldErrors;
  readonly valid: boolean;
}

/** The message for one trimmed field, or `undefined` when it is fine. */
function fieldError(value: string, max: number, required: string, tooLong: string): string | undefined {
  if (value === '') return required;
  return value.length > max ? tooLong : undefined;
}

export function validateFeatureRequest(draft: Partial<DhFeatureRequestDraft>): DhFeatureRequestValidation {
  const title = typeof draft.title === 'string' ? draft.title.trim() : '';
  const summary = typeof draft.summary === 'string' ? draft.summary.trim() : '';
  const copy = DH_FEATURE_REQUESTS_COPY;
  const titleError = fieldError(title, DH_FEATURE_REQUEST_TITLE_MAX, copy.titleRequired, copy.titleTooLong);
  const summaryError = fieldError(summary, DH_FEATURE_REQUEST_SUMMARY_MAX, copy.summaryRequired, copy.summaryTooLong);
  const errors: DhFeatureRequestFieldErrors = {
    ...(titleError === undefined ? {} : { title: titleError }),
    ...(summaryError === undefined ? {} : { summary: summaryError }),
  };
  return { value: { title, summary }, errors, valid: titleError === undefined && summaryError === undefined };
}

/** Most votes first; a tie goes to the newer request. */
export function compareFeatureRequests(a: DhFeatureRequest, b: DhFeatureRequest): number {
  return b.voteCount - a.voteCount || Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export function sortFeatureRequests(items: readonly DhFeatureRequest[]): DhFeatureRequest[] {
  return [...items].sort(compareFeatureRequests);
}

/** `Today`, or `2 Dec`, in the reader's own time zone. */
export function featureRequestDateLabel(createdAt: string, now: Date = new Date()): string {
  const date = new Date(createdAt);
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  if (sameDay) return DH_FEATURE_REQUESTS_COPY.today;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
}

/** `Requested by Sample user 3 · 2 Dec`, or `Requested by you · Today`. */
export function featureRequestByline(request: DhFeatureRequest, now: Date = new Date()): string {
  const who = request.requestedBy.isCurrentUser ? DH_FEATURE_REQUESTS_COPY.you : request.requestedBy.displayName;
  return `Requested by ${who} · ${featureRequestDateLabel(request.createdAt, now)}`;
}

export function featureRequestVoteWord(count: number): string {
  return count === 1 ? DH_FEATURE_REQUESTS_COPY.vote : DH_FEATURE_REQUESTS_COPY.votes;
}
