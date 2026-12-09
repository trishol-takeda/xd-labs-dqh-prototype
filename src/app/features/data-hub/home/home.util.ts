import { Tone } from '../../../core/constants/remediation.constants';
import { DhBand, DhDimension, DhDomain, DhProduct, DhTable } from '../core/data-hub.model';
import { DH_DIMENSIONS, dhBand } from '../core/data-hub.seed';

/** Shown wherever a figure is missing. */
export const DH_EMPTY_VALUE = '—';

/** A pool's score with its change since the previous run. */
export interface DhRollup {
  /** Mean of the scored products, unrounded. */
  readonly score: number;
  /** Mean change over the products that have both runs; null when none has. */
  readonly delta: number | null;
  /** How many products were scored. */
  readonly scored: number;
}

export interface DhDimensionMean {
  readonly dimension: DhDimension;
  readonly score: number;
}

export interface DhProductExtreme {
  readonly product: DhProduct;
  readonly score: number;
}

/** What the estate band and every domain card show. */
export interface DhPoolSummary {
  readonly rollup: DhRollup | null;
  readonly ruleCount: number;
  readonly lowestProduct: DhProductExtreme | null;
  readonly highestProduct: DhProductExtreme | null;
  readonly lowestDimension: DhDimensionMean | null;
  readonly highestDimension: DhDimensionMean | null;
}

export interface DhDomainSummary extends DhPoolSummary {
  readonly domain: DhDomain;
  readonly products: readonly DhProduct[];
}

export interface DhSubDomainSummary {
  readonly name: string;
  readonly rollup: DhRollup | null;
}

/** One line of the domain's product table. */
export interface DhProductRow {
  readonly product: DhProduct;
  readonly delta: number | null;
  /** Failing records across the product's rules; null when no rule runs. */
  readonly failingRecords: number | null;
  readonly lowestDimension: DhDimensionMean | null;
}

export type DhSortKey = 'name' | 'subDomain' | 'score' | 'delta' | 'failingRecords';
export type DhSortDir = 'asc' | 'desc';

export interface DhSort {
  readonly key: DhSortKey;
  readonly dir: DhSortDir;
}

export const DH_DEFAULT_SORT: DhSort = { key: 'score', dir: 'asc' };

export const DH_ALL_SUB_DOMAINS = '';

export interface DhRowFilter {
  /** A sub-domain name, or DH_ALL_SUB_DOMAINS. */
  readonly subDomain: string;
  readonly query: string;
}

type TablesOf = (product: DhProduct) => readonly DhTable[];

const mean = (values: readonly number[]): number | null => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);

/**
 * A pool's score is the plain mean of its scored products: an unscored product is a coverage gap,
 * not a zero. The change compares like for like, over the products scored on both runs.
 */
export function dhRollup(products: readonly DhProduct[]): DhRollup | null {
  const scored = products.filter((p): p is DhProduct & { score: number } => p.score !== null);
  const score = mean(scored.map((p) => p.score));
  if (score === null) return null;
  const comparable = scored.filter((p) => p.previousScore !== null);
  const now = mean(comparable.map((p) => p.score));
  const before = mean(comparable.map((p) => p.previousScore as number));
  return { score, delta: now === null || before === null ? null : now - before, scored: scored.length };
}

/** The lowest or highest scored product; the first in order wins a tie. */
export function dhExtremeProduct(products: readonly DhProduct[], kind: 'lowest' | 'highest'): DhProductExtreme | null {
  let best: DhProductExtreme | null = null;
  for (const product of products) {
    if (product.score === null) continue;
    if (!best || (kind === 'lowest' ? product.score < best.score : product.score > best.score)) {
      best = { product, score: product.score };
    }
  }
  return best;
}

/** Each dimension's mean across the pool's products that score it, in DH_DIMENSIONS order. */
export function dhDimensionMeans(products: readonly DhProduct[]): DhDimensionMean[] {
  return DH_DIMENSIONS.flatMap((dimension) => {
    const scores = products.flatMap((p) => p.dimensions.filter((d) => d.dimension === dimension && d.score !== null).map((d) => d.score as number));
    const score = mean(scores);
    return score === null ? [] : [{ dimension, score }];
  });
}

export function dhExtremeDimension(means: readonly DhDimensionMean[], kind: 'lowest' | 'highest'): DhDimensionMean | null {
  let best: DhDimensionMean | null = null;
  for (const m of means) {
    if (!best || (kind === 'lowest' ? m.score < best.score : m.score > best.score)) best = m;
  }
  return best;
}

/** A single product's weakest dimension. */
export function dhProductLowestDimension(product: DhProduct): DhDimensionMean | null {
  return dhExtremeDimension(dhDimensionMeans([product]), 'lowest');
}

export function dhRuleCount(products: readonly DhProduct[], tablesOf: TablesOf): number {
  return products.reduce((n, p) => n + tablesOf(p).reduce((m, t) => m + t.rules.length, 0), 0);
}

export function dhFailingRecords(product: DhProduct, tablesOf: TablesOf): number | null {
  const rules = tablesOf(product).flatMap((t) => t.rules);
  return rules.length ? rules.reduce((n, r) => n + r.failingRecords, 0) : null;
}

export function dhPoolSummary(products: readonly DhProduct[], tablesOf: TablesOf): DhPoolSummary {
  const means = dhDimensionMeans(products);
  return {
    rollup: dhRollup(products),
    ruleCount: dhRuleCount(products, tablesOf),
    lowestProduct: dhExtremeProduct(products, 'lowest'),
    highestProduct: dhExtremeProduct(products, 'highest'),
    lowestDimension: dhExtremeDimension(means, 'lowest'),
    highestDimension: dhExtremeDimension(means, 'highest'),
  };
}

/** Orders pools weakest first; a pool with nothing scored goes last; ties by name. */
function byRollup(a: { name: string; rollup: DhRollup | null }, b: { name: string; rollup: DhRollup | null }): number {
  return (
    Number(a.rollup === null) - Number(b.rollup === null) || (a.rollup?.score ?? 0) - (b.rollup?.score ?? 0) || a.name.localeCompare(b.name)
  );
}

/** One summary per domain, weakest first. */
export function dhDomainSummaries(domains: readonly DhDomain[], products: readonly DhProduct[], tablesOf: TablesOf): DhDomainSummary[] {
  return domains
    .map((domain) => {
      const own = products.filter((p) => p.domainId === domain.id);
      return { domain, products: own, ...dhPoolSummary(own, tablesOf) };
    })
    .sort((a, b) => byRollup({ name: a.domain.name, rollup: a.rollup }, { name: b.domain.name, rollup: b.rollup }));
}

/** The sub-domains that hold products, weakest first, each with its products' rollup. */
export function dhSubDomainSummaries(products: readonly DhProduct[]): DhSubDomainSummary[] {
  const groups = new Map<string, DhProduct[]>();
  for (const p of products) groups.set(p.subDomain, [...(groups.get(p.subDomain) ?? []), p]);
  return [...groups].map(([name, members]) => ({ name, rollup: dhRollup(members) })).sort(byRollup);
}

export function dhProductRow(product: DhProduct, tablesOf: TablesOf): DhProductRow {
  return {
    product,
    delta: product.score !== null && product.previousScore !== null ? product.score - product.previousScore : null,
    failingRecords: dhFailingRecords(product, tablesOf),
    lowestDimension: dhProductLowestDimension(product),
  };
}

export function dhFilterRows(rows: readonly DhProductRow[], filter: DhRowFilter): DhProductRow[] {
  const q = filter.query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (filter.subDomain === DH_ALL_SUB_DOMAINS || r.product.subDomain === filter.subDomain) &&
      (!q || r.product.name.toLowerCase().includes(q) || (r.product.trustee ?? '').toLowerCase().includes(q)),
  );
}

function sortValue(row: DhProductRow, key: DhSortKey): string | number | null {
  switch (key) {
    case 'name':
      return row.product.name;
    case 'subDomain':
      return row.product.subDomain;
    case 'score':
      return row.product.score;
    case 'delta':
      return row.delta;
    case 'failingRecords':
      return row.failingRecords;
  }
}

/** Sorts by one column; rows without a value go last in either direction; ties by name. */
export function dhSortRows(rows: readonly DhProductRow[], sort: DhSort): DhProductRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1;
    } else {
      const c = typeof va === 'string' ? va.localeCompare(vb as string) : va - (vb as number);
      if (c !== 0) return sign * c;
    }
    return a.product.name.localeCompare(b.product.name);
  });
}

/** Clicking the sorted column flips it; another column starts in its natural direction. */
export function dhNextSort(current: DhSort, key: DhSortKey): DhSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'failingRecords' ? 'desc' : 'asc' };
}

/** The ids of the lowest and highest scored rows, when they differ. */
export function dhRowExtremes(rows: readonly DhProductRow[]): { lowest: string | null; highest: string | null } {
  const products = rows.map((r) => r.product);
  const low = dhExtremeProduct(products, 'lowest');
  const high = dhExtremeProduct(products, 'highest');
  if (!low || !high || low.score === high.score) return { lowest: null, highest: null };
  return { lowest: low.product.id, highest: high.product.id };
}

/** 93.14 → "93.1%". */
export function dhFormatScore(score: number | null): string {
  return score === null ? DH_EMPTY_VALUE : `${score.toFixed(1)}%`;
}

export type DhDeltaDirection = 'up' | 'down' | 'flat';

/** A change too small to show at one decimal is no change. */
export function dhDeltaDirection(delta: number): DhDeltaDirection {
  if (Math.abs(delta) < 0.05) return 'flat';
  return delta > 0 ? 'up' : 'down';
}

/** "+0.3 pts", "−1.2 pts" (true minus sign), "0.0 pts". */
export function dhFormatDelta(delta: number): string {
  const dir = dhDeltaDirection(delta);
  const value = Math.abs(delta).toFixed(1);
  if (dir === 'flat') return '0.0 pts';
  return `${dir === 'up' ? '+' : '−'}${value} pts`;
}

/** What a screen reader hears for a change. */
export function dhSpokenDelta(delta: number): string {
  const dir = dhDeltaDirection(delta);
  const value = Math.abs(delta).toFixed(1);
  if (dir === 'flat') return 'No change since the previous run';
  return `${dir === 'up' ? 'Up' : 'Down'} ${value} points since the previous run`;
}

export const DH_BAND_INFO: Readonly<Record<DhBand, { label: string; tone: Tone; icon: string }>> = {
  good: { label: 'Good', tone: 'success', icon: 'check' },
  warning: { label: 'Needs attention', tone: 'warning', icon: 'alert' },
  critical: { label: 'Critical', tone: 'danger', icon: 'x' },
  unscored: { label: 'Not scored', tone: 'neutral', icon: 'minus' },
};

export function dhBandInfo(score: number | null): { band: DhBand; label: string; tone: Tone; icon: string } {
  const band = dhBand(score);
  return { band, ...DH_BAND_INFO[band] };
}

/** "1 rule" / "1,234 rules". */
export function dhRuleCountLabel(count: number): string {
  return `${count.toLocaleString('en-GB')} ${count === 1 ? 'rule' : 'rules'}`;
}
