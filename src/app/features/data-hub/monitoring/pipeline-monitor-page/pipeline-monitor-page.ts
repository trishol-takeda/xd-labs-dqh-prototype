import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDate } from '../../../../core/util/format';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { Pagination } from '../../../../ui/pagination/pagination';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DhPipeline, DhRunStatus, DhTable } from '../../core/data-hub.model';
import { DataHubStore } from '../../core/data-hub-store.service';
import { MonitorInteractionsService } from '../shared/monitor-interactions.service';
import { MonitorSheet } from '../shared/monitor-sheet/monitor-sheet';
import {
  EMPTY_PIPELINE_FILTER,
  PipelineFilter,
  PipelineRow,
  PipelineSortKey,
  RUN_STATUS_INFO,
  RUN_STATUS_ORDER,
  SortDir,
  ariaSort,
  averageDuration,
  consecutiveFailures,
  countByStatus,
  filterPipelines,
  formatMinutes,
  isPipelineFilterActive,
  lastSuccess,
  latestRun,
  pageSlice,
  pipelineStatus,
  sortPipelines,
  successRate,
  toggleInList,
} from '../shared/monitoring.util';
import { RunHistory } from '../shared/run-history/run-history';

const PAGE_SIZE = 10;

/** Pipeline Monitor: status tiles, filters, a sortable table of pipelines with expandable run history, and a details sheet. */
@Component({
  selector: 'app-dh-pipeline-monitor-page',
  imports: [RouterLink, Badge, Icon, Pagination, StatePanel, MonitorSheet, RunHistory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pipeline-monitor-page.html',
  styleUrls: ['../shared/monitor.css', './pipeline-monitor-page.css'],
})
export class PipelineMonitorPage {
  protected readonly store = inject(DataHubStore);
  protected readonly interactions = inject(MonitorInteractionsService);

  protected readonly info = RUN_STATUS_INFO;
  protected readonly statusOptions = RUN_STATUS_ORDER;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly tileStatuses: readonly DhRunStatus[] = ['failed', 'delayed', 'running', 'succeeded'];
  protected readonly tileText: Readonly<Partial<Record<DhRunStatus, string>>> = {
    failed: 'Latest run failed',
    delayed: 'Waiting on an upstream load',
    running: 'In progress now',
    succeeded: 'Latest run completed',
  };
  protected readonly date = (iso: string | null) => (iso ? formatDate(iso, true) : '—');
  protected readonly minutes = formatMinutes;

  protected readonly filter = signal<PipelineFilter>(EMPTY_PIPELINE_FILTER);
  protected readonly sortKey = signal<PipelineSortKey>('status');
  protected readonly sortDir = signal<SortDir>('asc');
  protected readonly page = signal(1);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedId = signal<string | null>(null);

  protected readonly all = computed<PipelineRow[]>(() =>
    this.store.pipelines().map((pipeline) => ({
      pipeline,
      status: pipelineStatus(pipeline),
      lastRunAt: latestRun(pipeline)?.startedAt ?? null,
      successRate: successRate(pipeline.runs),
      productName: this.store.product(pipeline.productId)?.name ?? pipeline.productId,
      domainName: this.store.domain(pipeline.domainId)?.name ?? pipeline.domainId,
    })),
  );

  protected readonly counts = computed(() => countByStatus(this.all().map((r) => r.status)));
  protected readonly estateSuccessRate = computed(() => successRate(this.all().flatMap((r) => r.pipeline.runs)));
  protected readonly domains = computed(() => {
    const used = new Set(this.store.pipelines().map((p) => p.domainId));
    return this.store.domains().filter((d) => used.has(d.id));
  });

  private readonly pinnedIds = computed(() => this.interactions.pinnedIds('pipeline'));
  protected readonly pinnedCount = computed(() => this.all().filter((r) => this.pinnedIds().has(r.pipeline.id)).length);
  protected readonly filtersActive = computed(() => isPipelineFilterActive(this.filter()));
  protected readonly rows = computed(() => sortPipelines(filterPipelines(this.all(), this.filter(), this.pinnedIds()), this.sortKey(), this.sortDir()));
  protected readonly visible = computed(() => pageSlice(this.rows(), this.page(), PAGE_SIZE));

  protected readonly selected = computed(() => this.all().find((r) => r.pipeline.id === this.selectedId()) ?? null);
  protected readonly selectedDetails = computed(() => {
    const row = this.selected();
    if (!row) return null;
    const runs = row.pipeline.runs;
    const tables = row.pipeline.tableIds.map((id) => this.store.table(id)).filter((t): t is DhTable => !!t);
    return {
      row,
      latest: latestRun(row.pipeline),
      lastSuccess: lastSuccess(runs),
      avgDuration: averageDuration(runs),
      failuresInRow: consecutiveFailures(runs),
      tables,
    };
  });

  // ---- Filters ------------------------------------------------------------

  protected patchFilter(patch: Partial<PipelineFilter>): void {
    this.filter.update((f) => ({ ...f, ...patch }));
    this.page.set(1);
  }

  protected toggleStatus(status: DhRunStatus): void {
    this.patchFilter({ statuses: toggleInList(this.filter().statuses, status) });
  }

  protected clearFilters(): void {
    this.filter.set(EMPTY_PIPELINE_FILTER);
    this.page.set(1);
  }

  // ---- Sorting, paging, expanding -----------------------------------------

  protected sortBy(key: PipelineSortKey): void {
    if (this.sortKey() === key) this.sortDir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      this.sortKey.set(key);
      this.sortDir.set(key === 'lastRun' || key === 'successRate' ? 'desc' : 'asc');
    }
    this.page.set(1);
  }

  protected ariaSortFor(key: PipelineSortKey) {
    return ariaSort(this.sortKey() === key, this.sortDir());
  }

  protected sortIcon(key: PipelineSortKey): string {
    return this.sortKey() === key && this.sortDir() === 'desc' ? 'arrow-down' : 'arrow-up';
  }

  protected toggleExpanded(id: string): void {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // ---- Details and simulated interactions ---------------------------------

  protected openDetails(id: string): void {
    this.selectedId.set(id);
  }

  protected closeDetails(): void {
    this.selectedId.set(null);
  }

  protected isPinned(p: DhPipeline): boolean {
    return this.interactions.isPinned('pipeline', p.id);
  }

  protected isSubscribed(p: DhPipeline): boolean {
    return this.interactions.isSubscribed('pipeline', p.id);
  }

  /** A failure is acknowledged per run: a new failed run needs a new acknowledgement. */
  protected isAcknowledged(p: DhPipeline): boolean {
    const run = latestRun(p);
    return !!run && this.interactions.isAcknowledged('pipeline', p.id, run.startedAt);
  }

  protected acknowledge(p: DhPipeline): void {
    const run = latestRun(p);
    if (run) this.interactions.acknowledge('pipeline', p.id, run.startedAt);
  }

  protected rateTone(rate: number | null): 'success' | 'warning' | 'danger' | 'neutral' {
    if (rate === null) return 'neutral';
    if (rate < 70) return 'danger';
    return rate < 90 ? 'warning' : 'success';
  }
}
