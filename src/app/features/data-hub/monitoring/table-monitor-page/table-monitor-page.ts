import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { compact, formatDate, full } from '../../../../core/util/format';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { Pagination } from '../../../../ui/pagination/pagination';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhTable } from '../../core/data-hub.model';
import { DataHubStore } from '../../core/data-hub-store.service';
import { DH_TODAY } from '../../core/data-hub.seed';
import { MonitorInteractionsService } from '../shared/monitor-interactions.service';
import { MonitorSheet } from '../shared/monitor-sheet/monitor-sheet';
import {
  EMPTY_TABLE_FILTER,
  FRESHNESS_INFO,
  FRESHNESS_ORDER,
  FreshnessState,
  LoadStatusFilter,
  RUN_STATUS_INFO,
  SortDir,
  TableFilter,
  TableRow,
  TableSortKey,
  VOLUME_ANOMALY_THRESHOLD,
  ariaSort,
  filterTables,
  formatAge,
  formatChange,
  formatSla,
  freshness,
  isTableFilterActive,
  pageSlice,
  sortTables,
  toggleInList,
  volumeTrend,
} from '../shared/monitoring.util';
import { VolumeTrend } from '../shared/volume-trend/volume-trend';

const PAGE_SIZE = 15;
const FALLBACK_NOW = `${DH_TODAY}T04:30:00Z`;

/** Data Table Monitor: freshness against each table's SLA, the last load, and the row-volume trend with anomalies. */
@Component({
  selector: 'app-dh-table-monitor-page',
  imports: [RouterLink, Badge, Icon, Pagination, StatePanel, MonitorSheet, VolumeTrend],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table-monitor-page.html',
  styleUrls: ['../shared/monitor.css', './table-monitor-page.css'],
})
export class TableMonitorPage {
  protected readonly store = inject(DataHubStore);
  protected readonly interactions = inject(MonitorInteractionsService);

  protected readonly freshInfo = FRESHNESS_INFO;
  protected readonly freshOptions = FRESHNESS_ORDER;
  protected readonly loadInfo = RUN_STATUS_INFO;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly thresholdPct = Math.round(VOLUME_ANOMALY_THRESHOLD * 100);
  protected readonly age = formatAge;
  protected readonly sla = formatSla;
  protected readonly change = formatChange;
  protected readonly compact = compact;
  protected readonly full = full;
  protected readonly date = (iso: string | null) => (iso ? formatDate(iso, true) : '—');

  /** The reference "now": the catalogue's last run, never the real clock. */
  protected readonly now = computed(() => this.store.lastRunAt() ?? FALLBACK_NOW);

  protected readonly filter = signal<TableFilter>(EMPTY_TABLE_FILTER);
  protected readonly sortKey = signal<TableSortKey>('freshness');
  protected readonly sortDir = signal<SortDir>('desc');
  protected readonly page = signal(1);
  protected readonly selectedId = signal<string | null>(null);

  protected readonly all = computed<TableRow[]>(() => {
    const now = this.now();
    return this.store.tables().map((table) => {
      const product = this.store.product(table.productId);
      const domain = product ? this.store.domain(product.domainId) : undefined;
      return {
        table,
        fullName: `${table.schema}.${table.name}`,
        productName: product?.name ?? table.productId,
        domainId: product?.domainId ?? '',
        domainName: domain?.name ?? '—',
        freshness: freshness(table, now),
        volume: volumeTrend(table.volumeHistory),
      };
    });
  });

  protected readonly summary = computed(() => {
    const rows = this.all();
    const count = (fn: (r: TableRow) => boolean) => rows.filter(fn).length;
    return {
      total: rows.length,
      within: count((r) => r.freshness.state === 'within'),
      dueSoon: count((r) => r.freshness.state === 'due-soon'),
      exceeded: count((r) => r.freshness.state === 'exceeded'),
      failedLoads: count((r) => r.table.lastLoadStatus === 'failed'),
      anomalies: count((r) => r.volume.anomaly !== null),
    };
  });
  protected readonly freshCount = computed<Record<FreshnessState, number>>(() => {
    const s = this.summary();
    return { within: s.within, 'due-soon': s.dueSoon, exceeded: s.exceeded };
  });

  protected readonly domains = computed(() => {
    const used = new Set(this.all().map((r) => r.domainId));
    return this.store.domains().filter((d) => used.has(d.id));
  });

  private readonly pinnedIds = computed(() => this.interactions.pinnedIds('table'));
  protected readonly pinnedCount = computed(() => this.all().filter((r) => this.pinnedIds().has(r.table.id)).length);
  protected readonly filtersActive = computed(() => isTableFilterActive(this.filter()));
  protected readonly rows = computed(() => sortTables(filterTables(this.all(), this.filter(), this.pinnedIds()), this.sortKey(), this.sortDir()));
  protected readonly visible = computed(() => pageSlice(this.rows(), this.page(), PAGE_SIZE));

  protected readonly selected = computed(() => {
    const row = this.all().find((r) => r.table.id === this.selectedId());
    if (!row) return null;
    const pipelines = this.store.pipelines().filter((p) => p.tableIds.includes(row.table.id));
    const history = row.table.volumeHistory;
    const loads = history.map((rowsLoaded, i) => ({ index: i + 1, latest: i === history.length - 1, rows: rowsLoaded })).reverse();
    return { row, pipelines, loads };
  });

  // ---- Filters ------------------------------------------------------------

  protected patchFilter(patch: Partial<TableFilter>): void {
    this.filter.update((f) => ({ ...f, ...patch }));
    this.page.set(1);
  }

  protected toggleFreshness(state: FreshnessState): void {
    this.patchFilter({ freshness: toggleInList(this.filter().freshness, state) });
  }

  protected setLoadStatus(value: string): void {
    this.patchFilter({ loadStatus: value as LoadStatusFilter });
  }

  protected clearFilters(): void {
    this.filter.set(EMPTY_TABLE_FILTER);
    this.page.set(1);
  }

  // ---- Sorting ------------------------------------------------------------

  protected sortBy(key: TableSortKey): void {
    if (this.sortKey() === key) this.sortDir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      this.sortKey.set(key);
      this.sortDir.set(key === 'name' ? 'asc' : 'desc');
    }
    this.page.set(1);
  }

  protected ariaSortFor(key: TableSortKey) {
    return ariaSort(this.sortKey() === key, this.sortDir());
  }

  protected sortIcon(key: TableSortKey): string {
    return this.sortKey() === key && this.sortDir() === 'desc' ? 'arrow-down' : 'arrow-up';
  }

  // ---- Details and simulated interactions ---------------------------------

  protected openDetails(id: string): void {
    this.selectedId.set(id);
  }

  protected closeDetails(): void {
    this.selectedId.set(null);
  }

  protected isPinned(t: DhTable): boolean {
    return this.interactions.isPinned('table', t.id);
  }

  protected isSubscribed(t: DhTable): boolean {
    return this.interactions.isSubscribed('table', t.id);
  }

  /** An alert (late, failed or unusual load) is acknowledged per load. */
  protected isAcknowledged(t: DhTable): boolean {
    return this.interactions.isAcknowledged('table', t.id, t.lastLoadedAt);
  }

  protected acknowledge(t: DhTable): void {
    this.interactions.acknowledge('table', t.id, t.lastLoadedAt);
  }

  protected needsAttention(r: TableRow): boolean {
    return r.freshness.state === 'exceeded' || r.table.lastLoadStatus === 'failed' || r.volume.anomaly !== null;
  }
}
