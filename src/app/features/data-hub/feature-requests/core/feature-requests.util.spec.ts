import { describe, expect, it } from 'vitest';
import { DhFeatureRequest } from './feature-requests.model';
import {
  DH_FEATURE_REQUEST_SUMMARY_MAX,
  DH_FEATURE_REQUEST_TITLE_MAX,
  featureRequestByline,
  featureRequestDateLabel,
  featureRequestVoteWord,
  sortFeatureRequests,
  validateFeatureRequest,
} from './feature-requests.util';

function request(id: string, voteCount: number, createdAt: string, isCurrentUser = false): DhFeatureRequest {
  return {
    id,
    title: `Request ${id}`,
    summary: 'Summary',
    requestedBy: { displayName: `Sample user ${id}`, isCurrentUser },
    createdAt,
    voteCount,
    hasVoted: false,
  };
}

describe('validateFeatureRequest', () => {
  it('trims both fields', () => {
    const result = validateFeatureRequest({ title: '  A title  ', summary: '\n A summary \t' });
    expect(result.valid).toBe(true);
    expect(result.value).toEqual({ title: 'A title', summary: 'A summary' });
    expect(result.errors).toEqual({});
  });

  it('asks for both fields when they are empty or only spaces', () => {
    const result = validateFeatureRequest({ title: '   ', summary: '' });
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual({ title: 'Enter a title.', summary: 'Enter a summary.' });
  });

  it('accepts the limits exactly and rejects one character over', () => {
    expect(
      validateFeatureRequest({ title: 'a'.repeat(DH_FEATURE_REQUEST_TITLE_MAX), summary: 'b'.repeat(DH_FEATURE_REQUEST_SUMMARY_MAX) }).valid,
    ).toBe(true);
    expect(
      validateFeatureRequest({ title: 'a'.repeat(DH_FEATURE_REQUEST_TITLE_MAX + 1), summary: 'b'.repeat(DH_FEATURE_REQUEST_SUMMARY_MAX + 1) }).errors,
    ).toEqual({ title: 'Keep the title under 120 characters.', summary: 'Keep the summary under 2000 characters.' });
  });

  it('counts the limit after trimming', () => {
    const padded = `  ${'a'.repeat(DH_FEATURE_REQUEST_TITLE_MAX)}  `;
    expect(validateFeatureRequest({ title: padded, summary: 'ok' }).valid).toBe(true);
  });
});

describe('sortFeatureRequests', () => {
  it('puts the most votes first and breaks a tie with the newer request', () => {
    const sorted = sortFeatureRequests([
      request('old-5', 5, '2026-12-01T10:00:00Z'),
      request('top', 9, '2026-11-01T10:00:00Z'),
      request('new-5', 5, '2026-12-08T10:00:00Z'),
      request('one', 1, '2026-12-09T10:00:00Z'),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['top', 'new-5', 'old-5', 'one']);
  });

  it('leaves the input untouched', () => {
    const items = [request('a', 1, '2026-12-01T10:00:00Z'), request('b', 2, '2026-12-01T10:00:00Z')];
    sortFeatureRequests(items);
    expect(items.map((item) => item.id)).toEqual(['a', 'b']);
  });
});

describe('featureRequestDateLabel', () => {
  const now = new Date(2026, 11, 9, 15, 0);

  it('says Today for a request from today', () => {
    expect(featureRequestDateLabel(new Date(2026, 11, 9, 0, 5).toISOString(), now)).toBe('Today');
  });

  it('gives day and short month otherwise', () => {
    expect(featureRequestDateLabel(new Date(2026, 11, 2, 12, 0).toISOString(), now)).toBe('2 Dec');
    expect(featureRequestDateLabel(new Date(2025, 11, 9, 12, 0).toISOString(), now)).toBe('9 Dec');
  });
});

describe('featureRequestByline', () => {
  const now = new Date(2026, 11, 9, 15, 0);

  it('names the requester', () => {
    expect(featureRequestByline(request('3', 1, new Date(2026, 11, 2, 12).toISOString()), now)).toBe('Requested by Sample user 3 · 2 Dec');
  });

  it('says you for the signed-in user’s own request', () => {
    expect(featureRequestByline(request('3', 1, now.toISOString(), true), now)).toBe('Requested by you · Today');
  });
});

describe('featureRequestVoteWord', () => {
  it('is singular for one vote only', () => {
    expect(featureRequestVoteWord(1)).toBe('vote');
    expect(featureRequestVoteWord(0)).toBe('votes');
    expect(featureRequestVoteWord(24)).toBe('votes');
  });
});
