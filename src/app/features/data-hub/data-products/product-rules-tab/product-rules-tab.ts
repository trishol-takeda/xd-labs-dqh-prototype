import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { full } from '../../../../core/util/format';
import { Icon } from '../../../../ui/icon/icon';
import { Pagination } from '../../../../ui/pagination/pagination';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhDimension, DhRuleStatus, DhTable } from '../../core/data-hub.model';
import { DH_DIMENSIONS } from '../../core/data-hub.seed';
import {
  DEFAULT_RULE_SORT,
  EMPTY_RULE_FILTER,
  RULE_STATUS_INFO,
  RULE_STATUS_ORDER,
  RuleFilter,
  RuleSortKey,
  SortState,
  ariaSort,
  clampPage,
  filterRuleRows,
  nextSort,
  pageSlice,
  ruleTally,
  sortRuleRows,
  toRuleRows,
} from '../data-products.util';
import { SortButton } from '../sort-button/sort-button';

const PAGE_SIZE = 10;

/** The Rules tab: every rule behind the product's score, with search, a status and dimension filter, sort and paging. */
@Component({
  selector: 'app-dh-product-rules-tab',
  imports: [Icon, Pagination, StatePanel, SortButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-rules-tab.html',
  styleUrl: './product-rules-tab.css',
})
export class ProductRulesTab {
  readonly tables = input.required<readonly DhTable[]>();
  readonly productName = input.required<string>();

  protected readonly ariaSort = ariaSort;
  protected readonly full = full;
  protected readonly statusInfo = RULE_STATUS_INFO;
  protected readonly statuses: readonly DhRuleStatus[] = RULE_STATUS_ORDER;
  protected readonly dimensions: readonly DhDimension[] = DH_DIMENSIONS;
  protected readonly pageSize = PAGE_SIZE;

  protected readonly filter = signal<RuleFilter>(EMPTY_RULE_FILTER);
  protected readonly sort = signal<SortState<RuleSortKey>>(DEFAULT_RULE_SORT);
  protected readonly page = linkedSignal<unknown, number>({ source: () => [this.filter(), this.sort()], computation: () => 1 });

  protected readonly all = computed(() => toRuleRows(this.tables()));
  protected readonly tally = computed(() => ruleTally(this.all().map((r) => r.rule)));
  protected readonly rows = computed(() => sortRuleRows(filterRuleRows(this.all(), this.filter()), this.sort()));
  protected readonly currentPage = computed(() => clampPage(this.page(), this.rows().length, PAGE_SIZE));
  protected readonly pageRows = computed(() => pageSlice(this.rows(), this.currentPage(), PAGE_SIZE));
  protected readonly filtered = computed(() => {
    const f = this.filter();
    return !!(f.search.trim() || f.status || f.dimension);
  });

  protected patch(change: Partial<RuleFilter>): void {
    this.filter.update((f) => ({ ...f, ...change }));
  }

  protected chooseDimension(value: string): void {
    this.patch({ dimension: (this.dimensions as readonly string[]).includes(value) ? (value as DhDimension) : '' });
  }

  protected sortBy(key: RuleSortKey): void {
    this.sort.update((s) => nextSort(s, key, key === 'failingRecords' ? 'desc' : 'asc'));
  }

  protected clear(): void {
    this.filter.set(EMPTY_RULE_FILTER);
  }
}
