import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { FeatureFlags } from '../../../core/feature-flags/feature-flags.service';
import { DemoState } from '../../../core/models/remediation.model';
import { PrototypeConfig } from '../../../core/state/prototype-config.service';
import { Icon } from '../../../ui/icon/icon';
import { StatePanel } from '../../../ui/state-panel/state-panel';
import { AssistantPanel } from '../assistant/assistant-panel/assistant-panel';
import { DataHubStore } from '../core/data-hub-store.service';
import { DataHubUi } from '../core/data-hub-ui.service';

interface HubTab {
  readonly label: string;
  readonly route: string;
}

/** The Data Hub's tabs, in release order. */
export const DATA_HUB_TABS: readonly HubTab[] = [
  { label: 'Home', route: '/hub/home' },
  { label: 'Data Products', route: '/hub/data-products' },
  { label: 'My Data', route: '/hub/my-data' },
  { label: 'Monitoring', route: '/hub/monitoring' },
  { label: 'Data Maturity', route: '/hub/data-maturity' },
];

const DETAIL_PAGE = /^\/hub\/data-products\/[^/?]+/;

/**
 * The Data Hub page: prototype controls, the page header (name, tabs, Ask Data Hub, Feature requests),
 * then the active tab, or a loading or error panel until the synthetic estate is ready.
 * A data product's detail page brings its own header, so the tabs step aside there.
 */
@Component({
  selector: 'app-dh-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, StatePanel, AssistantPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-hub-shell.html',
  styleUrl: './data-hub-shell.css',
})
export class DataHubShell {
  protected readonly store = inject(DataHubStore);
  protected readonly ui = inject(DataHubUi);
  protected readonly config = inject(PrototypeConfig);
  private readonly flags = inject(FeatureFlags);
  private readonly router = inject(Router);

  protected readonly tabs = DATA_HUB_TABS;

  protected readonly demos: readonly { key: DemoState; label: string }[] = [
    { key: 'none', label: 'Normal' },
    { key: 'loading', label: 'Loading' },
    { key: 'error', label: 'Error' },
    { key: 'empty', label: 'Empty' },
  ];

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly isDetailPage = computed(() => DETAIL_PAGE.test(this.path()));
  protected readonly onFeatureRequests = computed(() => this.path().startsWith('/hub/requests'));
  protected readonly featureRequestsEnabled = computed(() => this.flags.isEnabled('feature-requests'));

  constructor() {
    this.store.ensureLoaded();
  }

  protected retry(): void {
    this.config.demo.set('none');
    void this.store.load();
  }
}
