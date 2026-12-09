import { Tone } from '../../../../core/constants/remediation.constants';
import { DhPipeline, DhPipelineRun, DhRunStatus, DhTable } from '../../core/data-hub.model';

/** Pure logic behind the Pipeline Monitor and the Data Table Monitor: rollups, freshness, anomalies, filters, sorting. */

export type SortDir = 'asc' | 'desc';

export interface StatusInfo {
  readonly label: string;
  readonly tone: Tone;
  readonly icon: string;
}

export const RUN_STATUS_ORDER: readonly DhRunStatus[] = ['failed', 'delayed', 'running', 'not-started', 'succeeded'];

export const RUN_STATUS_INFO: Readonly<Record<DhRunStatus, StatusInfo>> = {
  succeeded: { label: 'Succeeded', tone: 'success', icon: 'check' },
  failed: { label: 'Failed', tone: 'danger', icon: 'x' },
  running: { label: 'Running', tone: 'info', icon: 'play' },
  delayed: { label: 'Delayed', tone: 'warning', icon: 'clock' },
  'not-started': { label: 'Not started', tone: 'neutral', icon: 'minus' },
};

// ---- Generic helpers ------------------------------------------------------

export function hoursBetween(fromIso: string, toIso: string): number {
  return (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 36e5;
}

/** 0.4 → "24 min", 5.2 → "5 h", 50 → "2 d 2 h". Negative ages read as "just now". */
export function formatAge(hours: number): string {
  if (hours < 1 / 60) return 'just now';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest ? `${days} d ${rest} h` : `${days} d`;
}

/** 1 → "1 hour", 24 → "1 day", 168 → "7 days". */
export function formatSla(hours: number): string {
  if (hours % 24 === 0) {
    const d = hours / 24;
    return `${d} day${d === 1 ? '' : 's'}`;
  }
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function matchesSearch(needle: string, ...values: readonly (string | null | undefined)[]): boolean {
  const n = needle.trim().toLowerCase();
  return !n || values.some((v) => !!v && v.toLowerCase().includes(n));
}

export function compareNullable(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

export function pageSlice<T>(rows: readonly T[], page: number, size: number): T[] {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return rows.slice((p - 1) * size, p * size);
}

export function toggleInList<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

// ---- Pipelines ------------------------------------------------------------

export function latestRun(p: DhPipeline): DhPipelineRun | null {
  return p.runs[0] ?? null;
}

/** The pipeline's current state is its newest run; no runs reads as not started. */
export function pipelineStatus(p: DhPipeline): DhRunStatus {
  return latestRun(p)?.status ?? 'not-started';
}

/** Share (0–100) of finished runs that succeeded; null when no run has finished. */
export function successRate(runs: readonly DhPipelineRun[]): number | null {
  const finished = runs.filter((r) => r.status === 'succeeded' || r.status === 'failed');
  if (!finished.length) return null;
  return Math.round((finished.filter((r) => r.status === 'succeeded').length / finished.length) * 100);
}

export function averageDuration(runs: readonly DhPipelineRun[]): number | null {
  const timed = runs.filter((r) => r.durationMinutes !== null);
  if (!timed.length) return null;
  return Math.round(timed.reduce((s, r) => s + (r.durationMinutes ?? 0), 0) / timed.length);
}

/** Failed runs in a row, counting from the newest finished run. Running/delayed runs on top are skipped. */
export function consecutiveFailures(runs: readonly DhPipelineRun[]): number {
  let n = 0;
  for (const r of runs) {
    if (r.status === 'running' || r.status === 'delayed' || r.status === 'not-started') {
      if (n === 0) continue;
      break;
    }
    if (r.status !== 'failed') break;
    n += 1;
  }
  return n;
}

export function lastSuccess(runs: readonly DhPipelineRun[]): DhPipelineRun | null {
  return runs.find((r) => r.status === 'succeeded') ?? null;
}

export type StatusCounts = Record<DhRunStatus, number>;

export function countByStatus(statuses: readonly DhRunStatus[]): StatusCounts {
  const counts: StatusCounts = { succeeded: 0, failed: 0, running: 0, delayed: 0, 'not-started': 0 };
  statuses.forEach((s) => (counts[s] += 1));
  return counts;
}

export interface PipelineRow {
  readonly pipeline: DhPipeline;
  readonly status: DhRunStatus;
  readonly lastRunAt: string | null;
  readonly successRate: number | null;
  readonly productName: string;
  readonly domainName: string;
}

export interface PipelineFilter {
  readonly search: string;
  readonly statuses: readonly DhRunStatus[];
  readonly domainId: string;
  readonly pinnedOnly: boolean;
}

export const EMPTY_PIPELINE_FILTER: PipelineFilter = { search: '', statuses: [], domainId: '', pinnedOnly: false };

export function isPipelineFilterActive(f: PipelineFilter): boolean {
  return !!f.search.trim() || f.statuses.length > 0 || !!f.domainId || f.pinnedOnly;
}

export function filterPipelines(rows: readonly PipelineRow[], f: PipelineFilter, pinned: ReadonlySet<string> = new Set()): PipelineRow[] {
  return rows.filter(
    (r) =>
      matchesSearch(f.search, r.pipeline.name, r.productName, r.pipeline.owner, r.domainName) &&
      (!f.statuses.length || f.statuses.includes(r.status)) &&
      (!f.domainId || r.pipeline.domainId === f.domainId) &&
      (!f.pinnedOnly || pinned.has(r.pipeline.id)),
  );
}

export type PipelineSortKey = 'name' | 'status' | 'lastRun' | 'successRate';

export function sortPipelines(rows: readonly PipelineRow[], key: PipelineSortKey, dir: SortDir): PipelineRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  const byName = (a: PipelineRow, b: PipelineRow) => a.pipeline.name.localeCompare(b.pipeline.name);
  return [...rows].sort((a, b) => {
    let c = 0;
    if (key === 'status') c = RUN_STATUS_ORDER.indexOf(a.status) - RUN_STATUS_ORDER.indexOf(b.status);
    else if (key === 'lastRun') c = (a.lastRunAt ?? '').localeCompare(b.lastRunAt ?? '');
    else if (key === 'successRate') c = compareNullable(a.successRate, b.successRate);
    else c = byName(a, b);
    return c * sign || byName(a, b);
  });
}

// ---- Tables: freshness ----------------------------------------------------

export type FreshnessState = 'within' | 'due-soon' | 'exceeded';

/** Share of the SLA after which a table reads as "due soon". */
export const DUE_SOON_RATIO = 0.75;

export const FRESHNESS_INFO: Readonly<Record<FreshnessState, StatusInfo>> = {
  within: { label: 'Within SLA', tone: 'success', icon: 'check' },
  'due-soon': { label: 'Due soon', tone: 'warning', icon: 'clock' },
  exceeded: { label: 'SLA exceeded', tone: 'danger', icon: 'alert' },
};

export const FRESHNESS_ORDER: readonly FreshnessState[] = ['exceeded', 'due-soon', 'within'];

export interface Freshness {
  readonly ageHours: number;
  readonly slaHours: number;
  /** Age as a share of the SLA: 1 means exactly at the limit. */
  readonly ratio: number;
  readonly state: FreshnessState;
  /** Hours past the SLA, 0 when within. */
  readonly overdueHours: number;
}

/** Freshness of a table measured against a reference "now" (the catalogue's last run, not the real clock). */
export function freshness(table: Pick<DhTable, 'lastLoadedAt' | 'freshnessSlaHours'>, nowIso: string): Freshness {
  const ageHours = Math.max(0, hoursBetween(table.lastLoadedAt, nowIso));
  const slaHours = table.freshnessSlaHours;
  const ratio = slaHours > 0 ? ageHours / slaHours : 0;
  const state: FreshnessState = ratio > 1 ? 'exceeded' : ratio >= DUE_SOON_RATIO ? 'due-soon' : 'within';
  return { ageHours, slaHours, ratio, state, overdueHours: Math.max(0, ageHours - slaHours) };
}

// ---- Tables: volume -------------------------------------------------------

export type VolumeAnomaly = 'drop' | 'spike' | null;

/** A latest load this far (as a share) from the baseline counts as an anomaly. */
export const VOLUME_ANOMALY_THRESHOLD = 0.25;

export interface VolumeTrend {
  readonly latest: number | null;
  /** Mean of the loads before the latest. */
  readonly baseline: number | null;
  /** Latest vs baseline, in percent (rounded); null without a baseline. */
  readonly changePct: number | null;
  readonly anomaly: VolumeAnomaly;
}

export function volumeTrend(history: readonly number[], threshold = VOLUME_ANOMALY_THRESHOLD): VolumeTrend {
  const latest = history.at(-1) ?? null;
  const prior = history.slice(0, -1);
  if (latest === null || !prior.length) return { latest, baseline: null, changePct: null, anomaly: null };
  const baseline = prior.reduce((s, n) => s + n, 0) / prior.length;
  if (baseline <= 0) return { latest, baseline, changePct: null, anomaly: null };
  const change = (latest - baseline) / baseline;
  const anomaly: VolumeAnomaly = change <= -threshold ? 'drop' : change >= threshold ? 'spike' : null;
  return { latest, baseline: Math.round(baseline), changePct: Math.round(change * 100), anomaly };
}

export function formatChange(pct: number | null): string {
  if (pct === null) return '—';
  if (pct === 0) return '0%';
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
}

export interface TableRow {
  readonly table: DhTable;
  readonly fullName: string;
  readonly productName: string;
  readonly domainId: string;
  readonly domainName: string;
  readonly freshness: Freshness;
  readonly volume: VolumeTrend;
}

export type LoadStatusFilter = '' | 'succeeded' | 'failed';

export interface TableFilter {
  readonly search: string;
  readonly freshness: readonly FreshnessState[];
  readonly loadStatus: LoadStatusFilter;
  readonly domainId: string;
  readonly anomaliesOnly: boolean;
  readonly pinnedOnly: boolean;
}

export const EMPTY_TABLE_FILTER: TableFilter = { search: '', freshness: [], loadStatus: '', domainId: '', anomaliesOnly: false, pinnedOnly: false };

export function isTableFilterActive(f: TableFilter): boolean {
  return !!f.search.trim() || f.freshness.length > 0 || !!f.loadStatus || !!f.domainId || f.anomaliesOnly || f.pinnedOnly;
}

export function filterTables(rows: readonly TableRow[], f: TableFilter, pinned: ReadonlySet<string> = new Set()): TableRow[] {
  return rows.filter(
    (r) =>
      matchesSearch(f.search, r.fullName, r.productName, r.domainName) &&
      (!f.freshness.length || f.freshness.includes(r.freshness.state)) &&
      (!f.loadStatus || (f.loadStatus === 'failed' ? r.table.lastLoadStatus === 'failed' : r.table.lastLoadStatus !== 'failed')) &&
      (!f.domainId || r.domainId === f.domainId) &&
      (!f.anomaliesOnly || r.volume.anomaly !== null) &&
      (!f.pinnedOnly || pinned.has(r.table.id)),
  );
}

export type TableSortKey = 'name' | 'freshness' | 'lastLoaded' | 'rows' | 'volume';

export function sortTables(rows: readonly TableRow[], key: TableSortKey, dir: SortDir): TableRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  const byName = (a: TableRow, b: TableRow) => a.fullName.localeCompare(b.fullName);
  return [...rows].sort((a, b) => {
    let c = 0;
    if (key === 'freshness') c = a.freshness.ratio - b.freshness.ratio;
    else if (key === 'lastLoaded') c = a.table.lastLoadedAt.localeCompare(b.table.lastLoadedAt);
    else if (key === 'rows') c = a.table.rowCount - b.table.rowCount;
    else if (key === 'volume') c = compareNullable(a.volume.changePct, b.volume.changePct);
    else c = byName(a, b);
    return c * sign || byName(a, b);
  });
}

export function ariaSort(active: boolean, dir: SortDir): 'ascending' | 'descending' | 'none' {
  if (!active) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
}
