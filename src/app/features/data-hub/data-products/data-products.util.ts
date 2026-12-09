import { Tone } from '../../../core/constants/remediation.constants';
import { DhBand, DhDimension, DhDimensionScore, DhDomain, DhProduct, DhRule, DhRuleStatus, DhTable } from '../core/data-hub.model';
import { dhBand } from '../core/data-hub.seed';

/**
 * Pure logic behind the Data Products tab and the product detail page:
 * labels, band and status mapping, filters, sorts, tallies and paging.
 */

// ---- Labels ------------------------------------------------------------------

export const UNSCORED_LABEL = 'Not yet scored';

/** 87.25 → "87.3%"; null → "Not yet scored". */
export function scoreLabel(score: number | null, empty = UNSCORED_LABEL): string {
  return score === null || !Number.isFinite(score) ? empty : `${score.toFixed(1)}%`;
}

export interface DeltaInfo {
  /** What is printed, e.g. "+1.2 pts". */
  readonly label: string;
  /** What a screen reader hears, e.g. "Up 1.2 points since the previous run". */
  readonly spoken: string;
  readonly tone: Tone;
  readonly icon: string;
}

/** The change between two scores, in points; null when either is missing. */
export function deltaInfo(current: number | null, previous: number | null): DeltaInfo | null {
  if (current === null || previous === null) return null;
  const delta = Math.round((current - previous) * 10) / 10;
  if (delta === 0) return { label: '0.0 pts', spoken: 'No change since the previous run', tone: 'neutral', icon: 'minus' };
  const size = Math.abs(delta).toFixed(1);
  return delta > 0
    ? { label: `+${size} pts`, spoken: `Up ${size} points since the previous run`, tone: 'success', icon: 'arrow-up' }
    : { label: `−${size} pts`, spoken: `Down ${size} points since the previous run`, tone: 'danger', icon: 'arrow-down' };
}

/** Signed change used for sorting; null when either score is missing. */
export function deltaValue(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : Math.round((current - previous) * 10) / 10;
}

// ---- Bands -------------------------------------------------------------------

export interface BandInfo {
  readonly label: string;
  /** Range in words, for the filter. */
  readonly range: string;
  readonly tone: Tone;
  readonly icon: string;
}

export const BAND_INFO: Readonly<Record<DhBand, BandInfo>> = {
  good: { label: 'Good', range: '90% and above', tone: 'success', icon: 'check' },
  warning: { label: 'Warning', range: '70% to 89.9%', tone: 'warning', icon: 'alert' },
  critical: { label: 'Critical', range: 'Below 70%', tone: 'danger', icon: 'x' },
  unscored: { label: UNSCORED_LABEL, range: 'No rule has run', tone: 'neutral', icon: 'minus' },
};

export const BAND_ORDER: readonly DhBand[] = ['good', 'warning', 'critical', 'unscored'];

export function bandOf(score: number | null): BandInfo {
  return BAND_INFO[dhBand(score)];
}

// ---- Rule status -------------------------------------------------------------

export interface StatusInfo {
  readonly label: string;
  readonly tone: Tone;
  readonly icon: string;
}

export const RULE_STATUS_INFO: Readonly<Record<DhRuleStatus, StatusInfo>> = {
  fail: { label: 'Failing', tone: 'danger', icon: 'x' },
  warning: { label: 'Warning', tone: 'warning', icon: 'alert' },
  pass: { label: 'Passing', tone: 'success', icon: 'check' },
};

export const RULE_STATUS_ORDER: readonly DhRuleStatus[] = ['fail', 'warning', 'pass'];

export interface RuleTally {
  readonly fail: number;
  readonly warning: number;
  readonly pass: number;
  readonly total: number;
}

export function ruleTally(rules: readonly Pick<DhRule, 'status'>[]): RuleTally {
  const t = { fail: 0, warning: 0, pass: 0, total: rules.length };
  for (const r of rules) t[r.status] += 1;
  return t;
}

// ---- Sorting -----------------------------------------------------------------

export type SortDirection = 'asc' | 'desc';

export interface SortState<K extends string> {
  readonly key: K;
  readonly direction: SortDirection;
}

/** Clicking the sorted column flips it; clicking another starts it at `firstDirection`. */
export function nextSort<K extends string>(current: SortState<K>, key: K, firstDirection: SortDirection = 'asc'): SortState<K> {
  if (current.key === key) return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  return { key, direction: firstDirection };
}

export function ariaSort<K extends string>(current: SortState<K>, key: K): 'ascending' | 'descending' | 'none' {
  if (current.key !== key) return 'none';
  return current.direction === 'asc' ? 'ascending' : 'descending';
}

type SortValue = string | number | null;

/** Compares two values; nulls always go last, whichever the direction. */
export function compareValues(a: SortValue, b: SortValue, direction: SortDirection): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const raw = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en-GB', { sensitivity: 'base' });
  return direction === 'asc' ? raw : -raw;
}

function sortBy<T>(items: readonly T[], value: (item: T) => SortValue, direction: SortDirection, tieBreak: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareValues(value(a), value(b), direction) || tieBreak(a).localeCompare(tieBreak(b)));
}

const matches = (needle: string, ...values: (string | null | undefined)[]): boolean =>
  !needle || values.some((v) => !!v && v.toLowerCase().includes(needle));

// ---- Paging ------------------------------------------------------------------

export function clampPage(page: number, total: number, size: number): number {
  const pages = Math.max(1, Math.ceil(total / size));
  return Math.min(Math.max(1, Math.floor(page) || 1), pages);
}

export function pageSlice<T>(items: readonly T[], page: number, size: number): T[] {
  return items.slice((page - 1) * size, page * size);
}

// ---- Catalogue ---------------------------------------------------------------

export interface ProductRow {
  readonly product: DhProduct;
  readonly domainName: string;
  readonly band: DhBand;
  readonly ruleCount: number;
  readonly failing: number;
}

export interface ProductFilter {
  readonly search: string;
  /** '' for every domain. */
  readonly domainId: string;
  /** '' for every sub-domain. */
  readonly subDomain: string;
  /** '' for every band. */
  readonly band: DhBand | '';
}

export const EMPTY_PRODUCT_FILTER: ProductFilter = { search: '', domainId: '', subDomain: '', band: '' };

export type ProductSortKey = 'name' | 'domain' | 'subDomain' | 'score' | 'failing';

export function toProductRow(product: DhProduct, domainName: string, tables: readonly DhTable[]): ProductRow {
  const rules = tables.flatMap((t) => t.rules);
  return {
    product,
    domainName,
    band: dhBand(product.score),
    ruleCount: rules.length,
    failing: rules.filter((r) => r.status === 'fail').length,
  };
}

export function filterProducts(rows: readonly ProductRow[], f: ProductFilter): ProductRow[] {
  const needle = f.search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.domainId || r.product.domainId === f.domainId) &&
      (!f.subDomain || r.product.subDomain === f.subDomain) &&
      (!f.band || r.band === f.band) &&
      matches(needle, r.product.name, r.domainName, r.product.subDomain, r.product.trustee, r.product.description),
  );
}

export function sortProducts(rows: readonly ProductRow[], sort: SortState<ProductSortKey>): ProductRow[] {
  const value = (r: ProductRow): SortValue => {
    switch (sort.key) {
      case 'domain':
        return r.domainName;
      case 'subDomain':
        return r.product.subDomain;
      case 'score':
        return r.product.score;
      case 'failing':
        return r.ruleCount ? r.failing : null;
      default:
        return r.product.name;
    }
  };
  return sortBy(rows, value, sort.direction, (r) => r.product.name);
}

export function hasActiveFilter(f: ProductFilter): boolean {
  return !!(f.search.trim() || f.domainId || f.subDomain || f.band);
}

export interface DomainCard {
  /** '' for "All domains". */
  readonly id: string;
  readonly name: string;
  readonly count: number;
  /** Mean score of the domain's scored products. */
  readonly score: number | null;
  readonly unscored: number;
}

const mean = (values: readonly number[]): number | null =>
  values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null;

/** "All domains" first, then one card per domain in catalogue order. */
export function domainCards(domains: readonly DhDomain[], products: readonly DhProduct[]): DomainCard[] {
  const card = (id: string, name: string, list: readonly DhProduct[]): DomainCard => {
    const scored = list.map((p) => p.score).filter((s): s is number => s !== null);
    return { id, name, count: list.length, score: mean(scored), unscored: list.length - scored.length };
  };
  return [card('', 'All domains', products), ...domains.map((d) => card(d.id, d.name, products.filter((p) => p.domainId === d.id)))];
}

// ---- Detail: dimensions ------------------------------------------------------

export interface DimensionSummary {
  readonly dimension: DhDimension;
  readonly score: number | null;
  readonly tally: RuleTally;
}

/** One summary per dimension the product reports, with the rules behind it counted. */
export function dimensionSummaries(dimensions: readonly DhDimensionScore[], rules: readonly DhRule[]): DimensionSummary[] {
  return dimensions.map((d) => ({ dimension: d.dimension, score: d.score, tally: ruleTally(rules.filter((r) => r.dimension === d.dimension)) }));
}

export function dimensionSummaryLabel(t: RuleTally): string {
  if (!t.total) return 'No rules';
  return `${t.total} ${t.total === 1 ? 'rule' : 'rules'} · ${t.fail} failing, ${t.warning} warning`;
}

// ---- Detail: tables ----------------------------------------------------------

export type TableSortKey = 'name' | 'schema' | 'rowCount' | 'rules' | 'score' | 'delta';

export function filterTables(tables: readonly DhTable[], search: string): DhTable[] {
  const needle = search.trim().toLowerCase();
  return tables.filter((t) => matches(needle, t.name, t.schema, `${t.schema}.${t.name}`));
}

export function sortTables(tables: readonly DhTable[], sort: SortState<TableSortKey>): DhTable[] {
  const value = (t: DhTable): SortValue => {
    switch (sort.key) {
      case 'schema':
        return t.schema;
      case 'rowCount':
        return t.rowCount;
      case 'rules':
        return t.rules.length;
      case 'score':
        return t.score;
      case 'delta':
        return deltaValue(t.score, t.previousScore);
      default:
        return t.name;
    }
  };
  return sortBy(tables, value, sort.direction, (t) => t.name);
}

// ---- Detail: rules -----------------------------------------------------------

export interface RuleRow {
  readonly rule: DhRule;
  readonly tableId: string;
  readonly tableName: string;
}

export interface RuleFilter {
  readonly search: string;
  readonly status: DhRuleStatus | '';
  readonly dimension: DhDimension | '';
}

export const EMPTY_RULE_FILTER: RuleFilter = { search: '', status: '', dimension: '' };

export type RuleSortKey = 'code' | 'description' | 'field' | 'table' | 'dimension' | 'passRate' | 'failingRecords';

/** Failing rules first: the lowest pass rate leads. */
export const DEFAULT_RULE_SORT: SortState<RuleSortKey> = { key: 'passRate', direction: 'asc' };

export function toRuleRows(tables: readonly DhTable[]): RuleRow[] {
  return tables.flatMap((t) => t.rules.map((rule) => ({ rule, tableId: t.id, tableName: t.name })));
}

export function filterRuleRows(rows: readonly RuleRow[], f: RuleFilter): RuleRow[] {
  const needle = f.search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.status || r.rule.status === f.status) &&
      (!f.dimension || r.rule.dimension === f.dimension) &&
      matches(needle, r.rule.code, r.rule.description, r.rule.field, r.tableName),
  );
}

export function sortRuleRows(rows: readonly RuleRow[], sort: SortState<RuleSortKey>): RuleRow[] {
  const value = (r: RuleRow): SortValue => {
    switch (sort.key) {
      case 'description':
        return r.rule.description;
      case 'field':
        return r.rule.field;
      case 'table':
        return r.tableName;
      case 'dimension':
        return r.rule.dimension;
      case 'passRate':
        return r.rule.passRate;
      case 'failingRecords':
        return r.rule.failingRecords;
      default:
        return r.rule.code;
    }
  };
  return sortBy(rows, value, sort.direction, (r) => r.rule.code);
}

/** The question the "Ask about this product" button puts to the assistant. */
export function askQuestion(product: Pick<DhProduct, 'name' | 'score'>): string {
  return product.score === null
    ? `Why is ${product.name} not yet scored?`
    : `Why is ${possessive(product.name)} score ${product.score.toFixed(1)}%?`;
}

/** "Alpha" → "Alpha's"; "Assay Results" → "Assay Results'". */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}
