import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { full } from '../../../../core/util/format';
import { Icon } from '../../../../ui/icon/icon';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhTable } from '../../core/data-hub.model';
import { SortState, TableSortKey, ariaSort, filterTables, nextSort, ruleTally, sortTables } from '../data-products.util';
import { DeltaValue } from '../delta-value/delta-value';
import { ScoreValue } from '../score-value/score-value';
import { SortButton } from '../sort-button/sort-button';

/** The Tables tab: one row per table of the product, with its score and change, searchable and sortable. */
@Component({
  selector: 'app-dh-product-tables-tab',
  imports: [Icon, StatePanel, DeltaValue, ScoreValue, SortButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-tables-tab.html',
  styleUrl: './product-tables-tab.css',
})
export class ProductTablesTab {
  readonly tables = input.required<readonly DhTable[]>();
  readonly productName = input.required<string>();

  protected readonly ariaSort = ariaSort;
  protected readonly full = full;
  protected readonly search = signal('');
  protected readonly sort = signal<SortState<TableSortKey>>({ key: 'score', direction: 'asc' });

  protected readonly rows = computed(() =>
    sortTables(filterTables(this.tables(), this.search()), this.sort()).map((table) => ({ table, tally: ruleTally(table.rules) })),
  );

  protected sortBy(key: TableSortKey): void {
    this.sort.update((s) => nextSort(s, key, key === 'rowCount' || key === 'rules' ? 'desc' : 'asc'));
  }
}
