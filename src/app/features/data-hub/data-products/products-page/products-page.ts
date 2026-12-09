import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDate } from '../../../../core/util/format';
import { Icon } from '../../../../ui/icon/icon';
import { Pagination } from '../../../../ui/pagination/pagination';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhBand } from '../../core/data-hub.model';
import { DataHubStore } from '../../core/data-hub-store.service';
import {
  BAND_INFO,
  BAND_ORDER,
  EMPTY_PRODUCT_FILTER,
  ProductFilter,
  ProductSortKey,
  SortState,
  ariaSort,
  clampPage,
  domainCards,
  filterProducts,
  hasActiveFilter,
  nextSort,
  pageSlice,
  scoreLabel,
  sortProducts,
  toProductRow,
} from '../data-products.util';
import { ScoreValue } from '../score-value/score-value';
import { SortButton } from '../sort-button/sort-button';

const PAGE_SIZE = 10;

/** The Data Products catalogue: domain cards, search and filters over a sortable, paged table of every product. */
@Component({
  selector: 'app-dh-products-page',
  imports: [RouterLink, Icon, Pagination, StatePanel, ScoreValue, SortButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './products-page.html',
  styleUrl: './products-page.css',
})
export class DataProductsPage {
  protected readonly store = inject(DataHubStore);
  protected readonly bandInfo = BAND_INFO;
  protected readonly bands: readonly DhBand[] = BAND_ORDER;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly ariaSort = ariaSort;
  protected readonly scoreLabel = scoreLabel;

  protected readonly filter = signal<ProductFilter>(EMPTY_PRODUCT_FILTER);
  protected readonly sort = signal<SortState<ProductSortKey>>({ key: 'name', direction: 'asc' });
  /** Back to page 1 whenever the filter or sort changes. */
  protected readonly page = linkedSignal<unknown, number>({ source: () => [this.filter(), this.sort()], computation: () => 1 });

  protected readonly lastRun = computed(() => {
    const at = this.store.lastRunAt();
    return at ? formatDate(at, true) : null;
  });

  protected readonly cards = computed(() => domainCards(this.store.domains(), this.store.products()));

  private readonly domainNames = computed(() => new Map(this.store.domains().map((d) => [d.id, d.name])));
  protected readonly all = computed(() =>
    this.store.products().map((p) => toProductRow(p, this.domainNames().get(p.domainId) ?? 'No domain', this.store.tablesOf(p))),
  );

  /** Sub-domains of the chosen domain, or of every domain. */
  protected readonly subDomains = computed(() => {
    const id = this.filter().domainId;
    const domains = this.store.domains().filter((d) => !id || d.id === id);
    return [...new Set(domains.flatMap((d) => d.subDomains))].sort((a, b) => a.localeCompare(b));
  });

  protected readonly rows = computed(() => sortProducts(filterProducts(this.all(), this.filter()), this.sort()));
  protected readonly currentPage = computed(() => clampPage(this.page(), this.rows().length, PAGE_SIZE));
  protected readonly pageRows = computed(() => pageSlice(this.rows(), this.currentPage(), PAGE_SIZE));
  protected readonly filtered = computed(() => hasActiveFilter(this.filter()));
  protected readonly resultsLabel = computed(() => `${this.rows().length} of ${this.all().length} data products`);
  protected readonly selectedDomainName = computed(
    () => this.cards().find((c) => c.id === this.filter().domainId)?.name ?? 'All domains',
  );

  protected patch(change: Partial<ProductFilter>): void {
    this.filter.update((f) => ({ ...f, ...change }));
  }

  protected chooseDomain(domainId: string): void {
    // A sub-domain from another domain would empty the table for no visible reason.
    const sub = this.filter().subDomain;
    const keepSub = !domainId || !!this.store.domain(domainId)?.subDomains.includes(sub);
    this.patch({ domainId, subDomain: keepSub ? sub : '' });
  }

  protected chooseBand(value: string): void {
    this.patch({ band: (this.bands as readonly string[]).includes(value) ? (value as DhBand) : '' });
  }

  protected sortBy(key: ProductSortKey): void {
    this.sort.update((s) => nextSort(s, key, key === 'score' || key === 'failing' ? 'desc' : 'asc'));
  }

  protected clear(): void {
    this.filter.set(EMPTY_PRODUCT_FILTER);
  }
}
