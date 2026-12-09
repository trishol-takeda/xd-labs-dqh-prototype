import { describe, expect, it } from 'vitest';
import { DhDimension, DhDomain, DhProduct, DhRule, DhTable } from '../core/data-hub.model';
import {
  DH_ALL_SUB_DOMAINS,
  dhBandInfo,
  dhDeltaDirection,
  dhDimensionMeans,
  dhDomainSummaries,
  dhExtremeProduct,
  dhFilterRows,
  dhFormatDelta,
  dhFormatScore,
  dhNextSort,
  dhPoolSummary,
  dhProductRow,
  dhRollup,
  dhRowExtremes,
  dhRuleCountLabel,
  dhSortRows,
  dhSpokenDelta,
  dhSubDomainSummaries,
} from './home.util';

const dims = (scores: Partial<Record<DhDimension, number>>) =>
  (['Completeness', 'Uniqueness', 'Validity', 'Consistency', 'Integrity', 'Timeliness'] as DhDimension[]).map((dimension) => ({
    dimension,
    score: scores[dimension] ?? null,
  }));

const product = (over: Partial<DhProduct>): DhProduct => ({
  id: 'p',
  name: 'P',
  description: '',
  domainId: 'd1',
  subDomain: 'S1',
  trustee: null,
  score: null,
  previousScore: null,
  history: [],
  dimensions: dims({}),
  tableIds: [],
  lastRunAt: null,
  tags: [],
  ...over,
});

const rule = (failingRecords: number): DhRule => ({
  id: 'r',
  code: 'X',
  description: '',
  field: 'f',
  dimension: 'Validity',
  passRate: 90,
  status: 'warning',
  failingRecords,
});

const table = (rules: DhRule[]): DhTable => ({
  id: 't',
  schema: 's',
  name: 't',
  productId: 'p',
  rowCount: 1,
  score: null,
  previousScore: null,
  rules,
  freshnessSlaHours: 24,
  lastLoadedAt: '2026-01-01T00:00:00Z',
  lastLoadStatus: 'succeeded',
  volumeHistory: [],
});

const a = product({ id: 'a', name: 'Alpha', score: 80, previousScore: 78, subDomain: 'S1', trustee: 'Sample trustee 1', dimensions: dims({ Validity: 70, Completeness: 90 }) });
const b = product({ id: 'b', name: 'Beta', score: 60, previousScore: null, subDomain: 'S2', dimensions: dims({ Validity: 50, Timeliness: 95 }) });
const c = product({ id: 'c', name: 'Gamma', score: 95, previousScore: 96, subDomain: 'S1' });
const u = product({ id: 'u', name: 'Unscored', subDomain: 'S3' });

const tablesById: Record<string, DhTable[]> = { a: [table([rule(5), rule(7)])], b: [table([rule(1)])], c: [], u: [] };
const tablesOf = (p: DhProduct) => tablesById[p.id] ?? [];

describe('dhRollup', () => {
  it('averages scored products and ignores unscored ones', () => {
    const r = dhRollup([a, b, c, u])!;
    expect(r.score).toBeCloseTo(78.333, 2);
    expect(r.scored).toBe(3);
  });
  it('takes the change over products with both runs only', () => {
    // a: 80 vs 78, c: 95 vs 96 → (87.5 − 87) = +0.5
    expect(dhRollup([a, b, c])!.delta).toBeCloseTo(0.5, 5);
  });
  it('is null when nothing is scored, and has no delta without previous runs', () => {
    expect(dhRollup([u])).toBeNull();
    expect(dhRollup([])).toBeNull();
    expect(dhRollup([b])!.delta).toBeNull();
  });
});

describe('extremes', () => {
  it('finds the lowest and highest scored product', () => {
    expect(dhExtremeProduct([a, b, c, u], 'lowest')?.product.id).toBe('b');
    expect(dhExtremeProduct([a, b, c, u], 'highest')?.product.id).toBe('c');
    expect(dhExtremeProduct([u], 'lowest')).toBeNull();
  });
  it('means each dimension across products, skipping unscored dimensions', () => {
    const means = dhDimensionMeans([a, b]);
    expect(means.find((m) => m.dimension === 'Validity')?.score).toBe(60);
    expect(means.map((m) => m.dimension)).toEqual(['Completeness', 'Validity', 'Timeliness']);
  });
  it('summarises a pool', () => {
    const s = dhPoolSummary([a, b, c, u], tablesOf);
    expect(s.ruleCount).toBe(3);
    expect(s.lowestDimension).toEqual({ dimension: 'Validity', score: 60 });
    expect(s.highestDimension).toEqual({ dimension: 'Timeliness', score: 95 });
    expect(s.lowestProduct?.product.name).toBe('Beta');
  });
  it('flags row extremes only when they differ', () => {
    const rows = [a, b, c].map((p) => dhProductRow(p, tablesOf));
    expect(dhRowExtremes(rows)).toEqual({ lowest: 'b', highest: 'c' });
    expect(dhRowExtremes([dhProductRow(a, tablesOf)])).toEqual({ lowest: null, highest: null });
  });
});

describe('domain and sub-domain summaries', () => {
  const domains: DhDomain[] = [
    { id: 'd1', name: 'One', subDomains: [] },
    { id: 'd2', name: 'Two', subDomains: [] },
    { id: 'd3', name: 'Three', subDomains: [] },
  ];
  it('orders domains weakest first with unscored last', () => {
    const products = [a, product({ id: 'x', domainId: 'd2', score: 50 })];
    expect(dhDomainSummaries(domains, products, tablesOf).map((d) => d.domain.id)).toEqual(['d2', 'd1', 'd3']);
  });
  it('orders sub-domains weakest first with unscored last', () => {
    expect(dhSubDomainSummaries([a, b, c, u]).map((s) => s.name)).toEqual(['S2', 'S1', 'S3']);
  });
});

describe('rows', () => {
  const rows = [a, b, c, u].map((p) => dhProductRow(p, tablesOf));
  it('builds a row with delta and failing records', () => {
    expect(rows[0].delta).toBe(2);
    expect(rows[0].failingRecords).toBe(12);
    expect(rows[2].failingRecords).toBeNull();
    expect(rows[1].lowestDimension?.dimension).toBe('Validity');
  });
  it('filters by sub-domain and by name or trustee', () => {
    expect(dhFilterRows(rows, { subDomain: 'S1', query: '' }).map((r) => r.product.id)).toEqual(['a', 'c']);
    expect(dhFilterRows(rows, { subDomain: DH_ALL_SUB_DOMAINS, query: 'gam' }).map((r) => r.product.id)).toEqual(['c']);
    expect(dhFilterRows(rows, { subDomain: DH_ALL_SUB_DOMAINS, query: 'TRUSTEE 1' }).map((r) => r.product.id)).toEqual(['a']);
  });
  it('sorts with missing values last in both directions', () => {
    expect(dhSortRows(rows, { key: 'score', dir: 'asc' }).map((r) => r.product.id)).toEqual(['b', 'a', 'c', 'u']);
    expect(dhSortRows(rows, { key: 'score', dir: 'desc' }).map((r) => r.product.id)).toEqual(['c', 'a', 'b', 'u']);
    expect(dhSortRows(rows, { key: 'delta', dir: 'desc' }).map((r) => r.product.id)).toEqual(['a', 'c', 'b', 'u']);
    expect(dhSortRows(rows, { key: 'name', dir: 'desc' }).map((r) => r.product.id)).toEqual(['u', 'c', 'b', 'a']);
  });
  it('flips the sorted column and starts others in their natural direction', () => {
    expect(dhNextSort({ key: 'score', dir: 'asc' }, 'score')).toEqual({ key: 'score', dir: 'desc' });
    expect(dhNextSort({ key: 'score', dir: 'asc' }, 'failingRecords')).toEqual({ key: 'failingRecords', dir: 'desc' });
    expect(dhNextSort({ key: 'score', dir: 'asc' }, 'name')).toEqual({ key: 'name', dir: 'asc' });
  });
});

describe('formatting', () => {
  it('formats scores to one decimal', () => {
    expect(dhFormatScore(93.14)).toBe('93.1%');
    expect(dhFormatScore(null)).toBe('—');
  });
  it('formats deltas signed in points', () => {
    expect(dhFormatDelta(0.34)).toBe('+0.3 pts');
    expect(dhFormatDelta(-1.26)).toBe('−1.3 pts');
    expect(dhFormatDelta(0.01)).toBe('0.0 pts');
    expect(dhDeltaDirection(-0.04)).toBe('flat');
    expect(dhSpokenDelta(-2)).toBe('Down 2.0 points since the previous run');
  });
  it('maps bands to a label, tone and icon', () => {
    expect(dhBandInfo(95)).toMatchObject({ band: 'good', tone: 'success' });
    expect(dhBandInfo(80)).toMatchObject({ band: 'warning', tone: 'warning', label: 'Needs attention' });
    expect(dhBandInfo(50)).toMatchObject({ band: 'critical', tone: 'danger' });
    expect(dhBandInfo(null)).toMatchObject({ band: 'unscored', tone: 'neutral' });
  });
  it('pluralises rule counts', () => {
    expect(dhRuleCountLabel(1)).toBe('1 rule');
    expect(dhRuleCountLabel(1234)).toBe('1,234 rules');
  });
});
