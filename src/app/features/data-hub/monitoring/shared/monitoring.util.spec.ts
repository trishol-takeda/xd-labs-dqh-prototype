import { describe, expect, it } from 'vitest';
import { DhPipeline, DhPipelineRun, DhRunStatus, DhTable } from '../../core/data-hub.model';
import {
  EMPTY_PIPELINE_FILTER,
  EMPTY_TABLE_FILTER,
  PipelineRow,
  TableRow,
  ariaSort,
  averageDuration,
  consecutiveFailures,
  countByStatus,
  filterPipelines,
  filterTables,
  formatAge,
  formatChange,
  formatMinutes,
  formatSla,
  freshness,
  isPipelineFilterActive,
  isTableFilterActive,
  lastSuccess,
  pageSlice,
  pipelineStatus,
  sortPipelines,
  sortTables,
  successRate,
  toggleInList,
  volumeTrend,
} from './monitoring.util';

const NOW = '2026-12-09T04:30:00Z';

const run = (status: DhRunStatus, hoursAgo = 0, duration: number | null = 10): DhPipelineRun => ({
  id: `r${hoursAgo}`,
  startedAt: new Date(new Date(NOW).getTime() - hoursAgo * 36e5).toISOString(),
  durationMinutes: status === 'running' ? null : duration,
  status,
  message: status === 'failed' ? 'Example failure' : null,
});

const pipeline = (id: string, runs: DhPipelineRun[], over: Partial<DhPipeline> = {}): DhPipeline => ({
  id,
  name: `${id}_ingest`,
  productId: `prod-${id}`,
  domainId: 'dom-a',
  schedule: 'Daily',
  owner: 'Sample owner 1',
  tableIds: [],
  runs,
  ...over,
});

const pRow = (p: DhPipeline): PipelineRow => ({
  pipeline: p,
  status: pipelineStatus(p),
  lastRunAt: p.runs[0]?.startedAt ?? null,
  successRate: successRate(p.runs),
  productName: `Product ${p.id}`,
  domainName: p.domainId === 'dom-a' ? 'Alpha' : 'Beta',
});

const table = (id: string, over: Partial<DhTable> = {}): DhTable => ({
  id,
  schema: 'x_curated',
  name: id,
  productId: 'prod-1',
  rowCount: 1000,
  score: null,
  previousScore: null,
  rules: [],
  freshnessSlaHours: 24,
  lastLoadedAt: '2026-12-09T00:30:00Z',
  lastLoadStatus: 'succeeded',
  volumeHistory: [100, 100, 100],
  ...over,
});

const tRow = (t: DhTable, domainId = 'dom-a'): TableRow => ({
  table: t,
  fullName: `${t.schema}.${t.name}`,
  productName: 'Product one',
  domainId,
  domainName: domainId,
  freshness: freshness(t, NOW),
  volume: volumeTrend(t.volumeHistory),
});

describe('formatting', () => {
  it('formats ages, SLAs, durations and changes', () => {
    expect(formatAge(0)).toBe('just now');
    expect(formatAge(0.5)).toBe('30 min');
    expect(formatAge(5.2)).toBe('5 h');
    expect(formatAge(50)).toBe('2 d 2 h');
    expect(formatAge(72)).toBe('3 d');
    expect(formatSla(1)).toBe('1 hour');
    expect(formatSla(6)).toBe('6 hours');
    expect(formatSla(24)).toBe('1 day');
    expect(formatSla(168)).toBe('7 days');
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(125)).toBe('2 h 5 min');
    expect(formatChange(null)).toBe('—');
    expect(formatChange(12)).toBe('+12%');
    expect(formatChange(-60)).toBe('−60%');
  });
});

describe('pipeline rollups', () => {
  it('takes the status from the newest run, and reads no runs as not started', () => {
    expect(pipelineStatus(pipeline('a', [run('failed'), run('succeeded', 24)]))).toBe('failed');
    expect(pipelineStatus(pipeline('a', []))).toBe('not-started');
  });

  it('computes the success rate over finished runs only', () => {
    expect(successRate([run('running'), run('succeeded', 24), run('failed', 48), run('succeeded', 72), run('succeeded', 96)])).toBe(75);
    expect(successRate([run('running')])).toBeNull();
  });

  it('averages timed runs and finds the last success', () => {
    const runs = [run('running'), run('failed', 24, 20), run('succeeded', 48, 10)];
    expect(averageDuration(runs)).toBe(15);
    expect(lastSuccess(runs)?.startedAt).toBe(runs[2].startedAt);
    expect(averageDuration([run('running')])).toBeNull();
  });

  it('counts failures in a row from the newest finished run', () => {
    expect(consecutiveFailures([run('failed'), run('failed', 24), run('succeeded', 48), run('failed', 72)])).toBe(2);
    expect(consecutiveFailures([run('running'), run('failed', 24), run('succeeded', 48)])).toBe(1);
    expect(consecutiveFailures([run('succeeded'), run('failed', 24)])).toBe(0);
  });

  it('counts statuses', () => {
    expect(countByStatus(['failed', 'failed', 'running'])).toEqual({ succeeded: 0, failed: 2, running: 1, delayed: 0, 'not-started': 0 });
  });
});

describe('filterPipelines and sortPipelines', () => {
  const rows = [
    pRow(pipeline('alpha', [run('succeeded', 1), run('succeeded', 25)])),
    pRow(pipeline('beta', [run('failed', 2), run('succeeded', 26)], { domainId: 'dom-b', owner: 'Sample owner 9' })),
    pRow(pipeline('gamma', [run('delayed', 3), run('failed', 27)])),
  ];

  it('filters by search, status, domain and pinned', () => {
    expect(filterPipelines(rows, EMPTY_PIPELINE_FILTER)).toHaveLength(3);
    expect(filterPipelines(rows, { ...EMPTY_PIPELINE_FILTER, search: 'owner 9' }).map((r) => r.pipeline.id)).toEqual(['beta']);
    expect(filterPipelines(rows, { ...EMPTY_PIPELINE_FILTER, search: 'product gamma' }).map((r) => r.pipeline.id)).toEqual(['gamma']);
    expect(filterPipelines(rows, { ...EMPTY_PIPELINE_FILTER, statuses: ['failed', 'delayed'] }).map((r) => r.pipeline.id)).toEqual(['beta', 'gamma']);
    expect(filterPipelines(rows, { ...EMPTY_PIPELINE_FILTER, domainId: 'dom-b' }).map((r) => r.pipeline.id)).toEqual(['beta']);
    expect(filterPipelines(rows, { ...EMPTY_PIPELINE_FILTER, pinnedOnly: true }, new Set(['alpha'])).map((r) => r.pipeline.id)).toEqual(['alpha']);
  });

  it('knows when a filter is active', () => {
    expect(isPipelineFilterActive(EMPTY_PIPELINE_FILTER)).toBe(false);
    expect(isPipelineFilterActive({ ...EMPTY_PIPELINE_FILTER, search: '  ' })).toBe(false);
    expect(isPipelineFilterActive({ ...EMPTY_PIPELINE_FILTER, statuses: ['failed'] })).toBe(true);
  });

  it('sorts worst status first, and by success rate or last run', () => {
    expect(sortPipelines(rows, 'status', 'asc').map((r) => r.pipeline.id)).toEqual(['beta', 'gamma', 'alpha']);
    expect(sortPipelines(rows, 'successRate', 'desc').map((r) => r.pipeline.id)).toEqual(['alpha', 'beta', 'gamma']);
    expect(sortPipelines(rows, 'lastRun', 'desc').map((r) => r.pipeline.id)).toEqual(['alpha', 'beta', 'gamma']);
    expect(sortPipelines(rows, 'name', 'desc').map((r) => r.pipeline.id)).toEqual(['gamma', 'beta', 'alpha']);
  });
});

describe('freshness', () => {
  it('measures age against the SLA from the reference time', () => {
    const f = freshness(table('t', { lastLoadedAt: '2026-12-09T00:30:00Z', freshnessSlaHours: 24 }), NOW);
    expect(f.ageHours).toBe(4);
    expect(f.state).toBe('within');
    expect(f.overdueHours).toBe(0);
  });

  it('reads 75% of the SLA as due soon and past it as exceeded', () => {
    expect(freshness(table('t', { lastLoadedAt: '2026-12-08T10:30:00Z' }), NOW).state).toBe('due-soon');
    const late = freshness(table('t', { lastLoadedAt: '2026-12-07T04:30:00Z' }), NOW);
    expect(late.state).toBe('exceeded');
    expect(late.overdueHours).toBe(24);
  });

  it('never reports a negative age', () => {
    expect(freshness(table('t', { lastLoadedAt: '2026-12-10T00:00:00Z' }), NOW).ageHours).toBe(0);
  });
});

describe('volumeTrend', () => {
  it('compares the latest load with the mean of the earlier ones', () => {
    expect(volumeTrend([100, 100, 110])).toEqual({ latest: 110, baseline: 100, changePct: 10, anomaly: null });
  });

  it('flags drops and spikes beyond the threshold', () => {
    expect(volumeTrend([100, 100, 40]).anomaly).toBe('drop');
    expect(volumeTrend([100, 100, 130]).anomaly).toBe('spike');
    expect(volumeTrend([100, 100, 80], 0.1).anomaly).toBe('drop');
  });

  it('copes with short or zero histories', () => {
    expect(volumeTrend([])).toEqual({ latest: null, baseline: null, changePct: null, anomaly: null });
    expect(volumeTrend([5]).changePct).toBeNull();
    expect(volumeTrend([0, 0, 5]).anomaly).toBeNull();
  });
});

describe('filterTables and sortTables', () => {
  const rows = [
    tRow(table('fresh_one')),
    tRow(table('late_one', { lastLoadedAt: '2026-12-06T04:30:00Z', rowCount: 50 }), 'dom-b'),
    tRow(table('failed_one', { lastLoadStatus: 'failed', volumeHistory: [100, 100, 20], rowCount: 5000 })),
  ];

  it('filters by freshness, load status, domain, anomaly, pinned and search', () => {
    expect(filterTables(rows, EMPTY_TABLE_FILTER)).toHaveLength(3);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, freshness: ['exceeded'] }).map((r) => r.table.id)).toEqual(['late_one']);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, loadStatus: 'failed' }).map((r) => r.table.id)).toEqual(['failed_one']);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, loadStatus: 'succeeded' })).toHaveLength(2);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, domainId: 'dom-b' }).map((r) => r.table.id)).toEqual(['late_one']);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, anomaliesOnly: true }).map((r) => r.table.id)).toEqual(['failed_one']);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, pinnedOnly: true }, new Set(['fresh_one'])).map((r) => r.table.id)).toEqual(['fresh_one']);
    expect(filterTables(rows, { ...EMPTY_TABLE_FILTER, search: 'X_CURATED.LATE' }).map((r) => r.table.id)).toEqual(['late_one']);
    expect(isTableFilterActive(EMPTY_TABLE_FILTER)).toBe(false);
    expect(isTableFilterActive({ ...EMPTY_TABLE_FILTER, anomaliesOnly: true })).toBe(true);
  });

  it('sorts by freshness ratio, rows and volume change', () => {
    expect(sortTables(rows, 'freshness', 'desc')[0].table.id).toBe('late_one');
    expect(sortTables(rows, 'rows', 'asc').map((r) => r.table.id)).toEqual(['late_one', 'fresh_one', 'failed_one']);
    expect(sortTables(rows, 'volume', 'asc')[0].table.id).toBe('failed_one');
  });
});

describe('helpers', () => {
  it('slices pages and clamps out-of-range pages', () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    expect(pageSlice(items, 1, 10)).toHaveLength(10);
    expect(pageSlice(items, 3, 10)).toEqual([20, 21, 22]);
    expect(pageSlice(items, 9, 10)).toEqual([20, 21, 22]);
    expect(pageSlice([], 1, 10)).toEqual([]);
  });

  it('toggles list members and maps aria-sort', () => {
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
    expect(ariaSort(false, 'asc')).toBe('none');
    expect(ariaSort(true, 'asc')).toBe('ascending');
    expect(ariaSort(true, 'desc')).toBe('descending');
  });
});
