import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { compact, full } from '../../../../core/util/format';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { Delta } from '../delta/delta';
import {
  DH_DEFAULT_SORT,
  DH_EMPTY_VALUE,
  DhProductRow,
  DhSort,
  DhSortKey,
  dhBandInfo,
  dhFormatScore,
  dhNextSort,
  dhRowExtremes,
  dhSortRows,
} from '../home.util';
import { ScoreBar } from '../score-bar/score-bar';

interface SortColumn {
  readonly key: DhSortKey;
  readonly label: string;
  readonly num?: boolean;
}

const SORT_NAMES: Readonly<Record<DhSortKey, string>> = {
  name: 'name',
  subDomain: 'sub-domain',
  score: 'score',
  delta: 'change',
  failingRecords: 'failing records',
};

/** A domain's data products, sortable by any figure. Each name links to the product's page. */
@Component({
  selector: 'app-dh-product-table',
  imports: [Badge, Delta, Icon, RouterLink, ScoreBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-table.html',
  styleUrl: './product-table.css',
})
export class ProductTable {
  readonly rows = input.required<readonly DhProductRow[]>();
  /** Visible caption naming the table. */
  readonly caption = input.required<string>();
  readonly sortChange = output<DhSort>();

  protected readonly sort = signal<DhSort>(DH_DEFAULT_SORT);
  protected readonly empty = DH_EMPTY_VALUE;
  protected readonly columns: readonly SortColumn[] = [
    { key: 'name', label: 'Data product' },
    { key: 'subDomain', label: 'Sub-domain' },
    { key: 'score', label: 'Score' },
    { key: 'delta', label: 'Change', num: true },
    { key: 'failingRecords', label: 'Failing records', num: true },
  ];

  protected readonly sorted = computed(() => dhSortRows(this.rows(), this.sort()));
  protected readonly extremes = computed(() => dhRowExtremes(this.rows()));
  protected readonly sortDescription = computed(() => {
    const s = this.sort();
    const order = s.key === 'name' || s.key === 'subDomain' ? (s.dir === 'asc' ? 'A to Z' : 'Z to A') : s.dir === 'asc' ? 'lowest first' : 'highest first';
    return `Sorted by ${SORT_NAMES[s.key]}, ${order}.`;
  });

  protected readonly formatScore = dhFormatScore;
  protected readonly compact = compact;
  protected readonly full = full;

  protected band(score: number | null) {
    return dhBandInfo(score);
  }

  protected ariaSort(key: DhSortKey): 'ascending' | 'descending' | null {
    const s = this.sort();
    if (s.key !== key) return null;
    return s.dir === 'asc' ? 'ascending' : 'descending';
  }

  protected sortBy(key: DhSortKey): void {
    this.sort.update((s) => dhNextSort(s, key));
    this.sortChange.emit(this.sort());
  }
}
