import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Breadcrumbs } from '../../../../ui/breadcrumbs/breadcrumbs';
import { Crumb } from '../../../../ui/breadcrumbs/breadcrumbs.model';
import { Icon } from '../../../../ui/icon/icon';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DataHubStore } from '../../core/data-hub-store.service';
import { DataHubUi } from '../../core/data-hub-ui.service';
import { Badge } from '../../../../ui/badge/badge';
import { askQuestion, bandOf, dimensionSummaries, ruleTally } from '../data-products.util';
import { DimensionCard } from '../dimension-card/dimension-card';
import { ProductRulesTab } from '../product-rules-tab/product-rules-tab';
import { ProductScoreCard } from '../product-score-card/product-score-card';
import { ProductTablesTab } from '../product-tables-tab/product-tables-tab';

type DetailTab = 'tables' | 'rules';

const TABS: readonly { id: DetailTab; label: string }[] = [
  { id: 'tables', label: 'Tables' },
  { id: 'rules', label: 'Rules' },
];

/**
 * One data product: its own header (the shell hides its tabs here), the overall score and
 * dimension cards, then Tables and Rules tabs. The open tab is kept in `?tab=` so it can be linked.
 */
@Component({
  selector: 'app-dh-product-detail-page',
  imports: [RouterLink, Badge, Breadcrumbs, Icon, StatePanel, DimensionCard, ProductRulesTab, ProductScoreCard, ProductTablesTab],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-detail-page.html',
  styleUrl: './product-detail-page.css',
})
export class ProductDetailPage {
  private readonly router = inject(Router);
  private readonly ui = inject(DataHubUi);
  protected readonly store = inject(DataHubStore);

  readonly productId = input.required<string>();
  /** Bound from the `tab` query parameter. */
  readonly tab = input<string>();

  protected readonly tabs = TABS;
  protected readonly activeTab = linkedSignal<DetailTab>(() => (this.tab() === 'rules' ? 'rules' : 'tables'));

  protected readonly product = computed(() => this.store.product(this.productId()) ?? null);
  protected readonly domain = computed(() => {
    const p = this.product();
    return p ? (this.store.domain(p.domainId) ?? null) : null;
  });
  protected readonly tables = computed(() => {
    const p = this.product();
    return p ? this.store.tablesOf(p) : [];
  });
  protected readonly rules = computed(() => this.tables().flatMap((t) => t.rules));
  protected readonly tally = computed(() => ruleTally(this.rules()));
  protected readonly dimensions = computed(() => dimensionSummaries(this.product()?.dimensions ?? [], this.rules()));
  protected readonly band = computed(() => bandOf(this.product()?.score ?? null));

  protected readonly crumbs = computed<Crumb[]>(() => {
    const p = this.product();
    const items: Crumb[] = [{ label: 'Data Hub', link: ['/hub', 'home'] }, { label: 'Data Products', link: ['/hub', 'data-products'] }];
    if (!p) return [...items, { label: 'Data product' }];
    return [...items, { label: this.domain()?.name ?? 'No domain', link: ['/hub', 'data-products'] }, { label: p.name }];
  });

  protected ask(): void {
    const p = this.product();
    if (p) this.ui.openAssistant(askQuestion(p));
  }

  protected selectTab(id: DetailTab): void {
    this.activeTab.set(id);
    void this.router.navigate([], { queryParams: { tab: id === 'tables' ? null : id }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Arrow keys, Home and End move between the tabs (automatic activation). */
  protected onTabKey(event: KeyboardEvent, index: number): void {
    const last = TABS.length - 1;
    const next =
      event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    this.selectTab(TABS[next].id);
    document.getElementById(`dh-tab-${TABS[next].id}`)?.focus();
  }
}
