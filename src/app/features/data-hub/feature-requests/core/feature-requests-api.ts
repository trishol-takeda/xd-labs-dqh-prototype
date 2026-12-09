import { Injectable } from '@angular/core';
import { DhFeatureRequest, DhFeatureRequestDraft, DhFeatureRequestErrorBody, DhFeatureRequestVoteResult } from './feature-requests.model';
import { DH_FEATURE_REQUESTS_DEMO_IDENTITY, DhFeatureRequestsMockBackend, DhMockResponse } from './feature-requests.mock-backend';

/**
 * Set to a comma list of `load`, `vote`, `create` (in the browser console:
 * `localStorage.setItem('dh.feature-requests.fail', 'vote')`) to make those calls fail,
 * so the error states can be shown in a test session. Remove the key to recover.
 */
export const DH_FEATURE_REQUESTS_FAIL_KEY = 'dh.feature-requests.fail';

/** Roughly a real round trip, so the skeleton and the disabled Add button are seen. */
export const DH_FEATURE_REQUESTS_LATENCY_MS = 350;

export type DhFeatureRequestsCall = 'load' | 'vote' | 'create';

/** A failed call: the status and body a real service would answer with. */
export class DhFeatureRequestsApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: DhFeatureRequestErrorBody,
  ) {
    super(body.message);
    this.name = 'DhFeatureRequestsApiError';
  }
}

/**
 * The only thing the Feature requests screen knows about where requests live. This one answers from
 * {@link DhFeatureRequestsMockBackend} in the browser after a short delay; replace the provider with an
 * HTTP implementation to go live, with no component changes.
 */
@Injectable({ providedIn: 'root' })
export class DhFeatureRequestsApi {
  private backend: DhFeatureRequestsMockBackend | null = null;

  list(): Promise<DhFeatureRequest[]> {
    return this.call('load', (mock) => mock.list());
  }

  create(draft: DhFeatureRequestDraft): Promise<DhFeatureRequest> {
    return this.call('create', (mock) => mock.create(draft));
  }

  setVote(id: string, voted: boolean): Promise<DhFeatureRequestVoteResult> {
    return this.call('vote', (mock) => (voted ? mock.vote(id) : mock.unvote(id)));
  }

  private async call<T>(kind: DhFeatureRequestsCall, run: (mock: DhFeatureRequestsMockBackend) => DhMockResponse<T>): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, DH_FEATURE_REQUESTS_LATENCY_MS));
    const response: DhMockResponse<T> = isFailing(kind) ? { status: 500, body: { message: 'Simulated failure for the preview.' } } : run(this.mock());
    if (response.status >= 400) throw new DhFeatureRequestsApiError(response.status, response.body as DhFeatureRequestErrorBody);
    return response.body as T;
  }

  private mock(): DhFeatureRequestsMockBackend {
    this.backend ??= new DhFeatureRequestsMockBackend({ storage: globalThis.localStorage, identity: () => DH_FEATURE_REQUESTS_DEMO_IDENTITY });
    return this.backend;
  }
}

/** Whether the fail switch in localStorage names this call. */
export function isFailing(call: DhFeatureRequestsCall): boolean {
  let value = '';
  try {
    value = globalThis.localStorage?.getItem(DH_FEATURE_REQUESTS_FAIL_KEY) ?? '';
  } catch {
    // Blocked storage: nothing is set to fail.
  }
  return value
    .split(',')
    .map((part) => part.trim())
    .includes(call);
}
