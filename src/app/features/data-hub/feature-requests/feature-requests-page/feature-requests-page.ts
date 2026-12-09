import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { Skeleton } from '../../../../ui/skeleton/skeleton';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhFeatureRequestsStore } from '../core/feature-requests-store.service';
import { DhFeatureRequest } from '../core/feature-requests.model';
import { DH_FEATURE_REQUESTS_COPY, featureRequestByline, featureRequestVoteWord } from '../core/feature-requests.util';
import { DhToasts } from '../core/toasts.service';
import { RequestFeatureDialog } from '../request-feature-dialog/request-feature-dialog';
import { ToastRegion } from '../toast-region/toast-region';

/**
 * Feature requests (`/hub/requests`, behind the `feature-requests` flag): every request ranked by total
 * votes, with the user's own +1 beside each, and a dialog to add one. Requests live in this browser
 * (localStorage) through a mock service; see DhFeatureRequestsApi.
 */
@Component({
  selector: 'app-dh-feature-requests-page',
  imports: [Icon, Skeleton, StatePanel, RequestFeatureDialog, ToastRegion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feature-requests-page.html',
  styleUrl: './feature-requests-page.css',
  host: { 'data-testid': 'dh-feature-requests-page' },
})
export class FeatureRequestsPage {
  protected readonly store = inject(DhFeatureRequestsStore);
  private readonly toasts = inject(DhToasts);

  protected readonly copy = DH_FEATURE_REQUESTS_COPY;
  protected readonly skeletonRows = [0, 1, 2, 3];
  protected readonly byline = featureRequestByline;
  protected readonly voteWord = featureRequestVoteWord;
  protected readonly dialogOpen = signal(false);
  private opener: HTMLElement | null = null;

  constructor() {
    void this.store.load();
  }

  protected openRequestDialog(event: Event): void {
    this.opener = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.dialogOpen.set(true);
  }

  protected onCreated(created: DhFeatureRequest): void {
    this.store.add(created);
    this.toasts.success(this.copy.added);
    this.closeDialog();
  }

  protected closeDialog(): void {
    this.dialogOpen.set(false);
    // The empty state's button goes once a request is added; fall back to the header button.
    const target = this.opener?.isConnected ? this.opener : document.querySelector<HTMLElement>('[data-testid="dh-feature-requests-open-dialog"]');
    setTimeout(() => target?.focus());
  }
}
