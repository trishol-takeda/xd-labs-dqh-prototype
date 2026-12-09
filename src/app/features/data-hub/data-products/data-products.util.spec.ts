import { describe, expect, it } from 'vitest';
import { DhDomain, DhProduct, DhRule, DhTable } from '../core/data-hub.model';
import {
  EMPTY_PRODUCT_FILTER,
  EMPTY_RULE_FILTER,
  ariaSort,
  askQuestion,
  bandOf,
  clampPage,
  compareValues,
  deltaInfo,
  dimensionSummaries,
  dimensionSummaryLabel,
  domainCards,
  filterProducts,
  filterRuleRows,
  filterTables,
  hasActiveFilter,
  nextSort,
  pageSlice,
  ruleTally,
  scoreLabel,
  sortProducts,
  sortRuleRows,
  sortTables,
  toProductRow,
  toRuleRows,
} from './data-products.util';

const rule = (over: Partial<DhRule>): DhRule => ({
  id: 'r', code: 'DH-X-0001', description: 'Value is filled in', field: 'f', dimension: 'Completeness',
  passRate: 100, status: 'pass', failingRecords: 0, ...over,
});

const table = (over: Partial<DhTable>): DhTable => ({
  id: 't', schema: 'x_curated', name: 'alpha_header', productId: 'p', rowCount: 100, score: 90, previousScore: 88,
  rules: [], freshnessSlaHours: 24, lastLoadedAt: '2026-12-09T00:00:00Z', lastLoadStatus: 'succeeded', volumeHistory: [], ...over,
});

const product = (over: Partial<DhProduct>): DhProduct => ({
  id: 'p', name: 'Alpha', description: 'Synthetic', domainId: 'd1', subDomain: 'S1', trustee: 'Sample trustee 1',
  score: 80, previousScore: 79, history: [], dimensions: [], tableIds: [], lastRunAt: null, tags: [], ...over,
});

const domains: DhDomain[] = [
  { id: 'd1', name: 'One', subDomains: ['S1', 'S2'] },
  { id: 'd2', name: 'Two', subDomains: ['S3'] },
];

describe('labels', () => {
  it('prints scores to one decimal, and words when unscored', () => {
    expect(scoreLabel(87.25)).toBe('87.3%');
    expect(scoreLabel(100)).toBe('100.0%');
    expect(scoreLabel(null)).toBe('Not yet scored');
    expect(scoreLabel(null, '—')).toBe('—');
  });

  it('signs deltas in points and speaks them', () => {
    expect(deltaInfo(80, 78.8)).toMatchObject({ label: '+1.2 pts', tone: 'success', icon: 'arrow-up' });
    expect(deltaInfo(78, 80.5)).toMatchObject({ label: '−2.5 pts', tone: 'danger', spoken: 'Down 2.5 points since the previous run' });
    expect(deltaInfo(80, 80)).toMatchObject({ label: '0.0 pts', tone: 'neutral' });
    expect(deltaInfo(null, 80)).toBeNull();
    expect(deltaInfo(80, null)).toBeNull();
  });

  it('maps scores to bands with a tone and an icon', () => {
    expect(bandOf(95)).toMatchObject({ label: 'Good', tone: 'success', icon: 'check' });
    expect(bandOf(75)).toMatchObject({ label: 'Warning', tone: 'warning' });
    expect(bandOf(40)).toMatchObject({ label: 'Critical', tone: 'danger' });
    expect(bandOf(null)).toMatchObject({ label: 'Not yet scored', tone: 'neutral' });
  });

  it('builds the assistant question', () => {
    expect(askQuestion({ name: 'Alpha', score: 81.04 })).toBe("Why is Alpha's score 81.0%?");
    expect(askQuestion({ name: 'Assay Results', score: 86.8 })).toBe("Why is Assay Results' score 86.8%?");
    expect(askQuestion({ name: 'Alpha', score: null })).toBe('Why is Alpha not yet scored?');
  });
});

describe('sorting helpers', () => {
  it('toggles direction on the same key and resets on a new one', () => {
    expect(nextSort({ key: 'a', direction: 'asc' }, 'a')).toEqual({ key: 'a', direction: 'desc' });
    expect(nextSort({ key: 'a', direction: 'desc' }, 'b', 'desc')).toEqual({ key: 'b', direction: 'desc' });
  });

  it('reports aria-sort', () => {
    expect(ariaSort({ key: 'a', direction: 'asc' }, 'a')).toBe('ascending');
    expect(ariaSort({ key: 'a', direction: 'desc' }, 'a')).toBe('descending');
    expect(ariaSort({ key: 'a', direction: 'asc' }, 'b')).toBe('none');
  });

  it('keeps nulls last in both directions', () => {
    expect(compareValues(null, 1, 'asc')).toBeGreaterThan(0);
    expect(compareValues(null, 1, 'desc')).toBeGreaterThan(0);
    expect(compareValues(2, 1, 'desc')).toBeLessThan(0);
    expect(compareValues('b', 'A', 'asc')).toBeGreaterThan(0);
  });
});

describe('paging', () => {
  it('clamps and slices', () => {
    expect(clampPage(5, 21, 10)).toBe(3);
    expect(clampPage(0, 21, 10)).toBe(1);
    expect(clampPage(2, 0, 10)).toBe(1);
    expect(pageSlice([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4]);
  });
});

describe('rule tallies', () => {
  it('counts each status', () => {
    const t = ruleTally([rule({ status: 'fail' }), rule({ status: 'fail' }), rule({ status: 'warning' }), rule({})]);
    expect(t).toEqual({ fail: 2, warning: 1, pass: 1, total: 4 });
  });

  it('summarises dimensions with their rules', () => {
    const rules = [rule({ dimension: 'Validity', status: 'fail' }), rule({ dimension: 'Validity' })];
    const [validity, timeliness] = dimensionSummaries(
      [{ dimension: 'Validity', score: 70 }, { dimension: 'Timeliness', score: null }],
      rules,
    );
    expect(validity.tally).toEqual({ fail: 1, warning: 0, pass: 1, total: 2 });
    expect(dimensionSummaryLabel(validity.tally)).toBe('2 rules · 1 failing, 0 warning');
    expect(dimensionSummaryLabel(timeliness.tally)).toBe('No rules');
  });
});

describe('catalogue', () => {
  const rows = [
    toProductRow(product({ id: 'a', name: 'Beta', score: 95 }), 'One', [table({ rules: [rule({ status: 'fail' }), rule({})] })]),
    toProductRow(product({ id: 'b', name: 'alpha', score: 60, subDomain: 'S2', trustee: null }), 'One', []),
    toProductRow(product({ id: 'c', name: 'Gamma', score: null, domainId: 'd2', subDomain: 'S3' }), 'Two', []),
  ];

  it('derives the band and failing count', () => {
    expect(rows[0]).toMatchObject({ band: 'good', ruleCount: 2, failing: 1 });
    expect(rows[2].band).toBe('unscored');
  });

  it('filters by search, domain, sub-domain and band', () => {
    expect(filterProducts(rows, EMPTY_PRODUCT_FILTER)).toHaveLength(3);
    expect(filterProducts(rows, { ...EMPTY_PRODUCT_FILTER, search: ' ALPHA ' }).map((r) => r.product.id)).toEqual(['b']);
    expect(filterProducts(rows, { ...EMPTY_PRODUCT_FILTER, search: 'two' }).map((r) => r.product.id)).toEqual(['c']);
    expect(filterProducts(rows, { ...EMPTY_PRODUCT_FILTER, domainId: 'd1' })).toHaveLength(2);
    expect(filterProducts(rows, { ...EMPTY_PRODUCT_FILTER, subDomain: 'S2' }).map((r) => r.product.id)).toEqual(['b']);
    expect(filterProducts(rows, { ...EMPTY_PRODUCT_FILTER, band: 'unscored' }).map((r) => r.product.id)).toEqual(['c']);
  });

  it('knows when a filter is active', () => {
    expect(hasActiveFilter(EMPTY_PRODUCT_FILTER)).toBe(false);
    expect(hasActiveFilter({ ...EMPTY_PRODUCT_FILTER, search: '  ' })).toBe(false);
    expect(hasActiveFilter({ ...EMPTY_PRODUCT_FILTER, band: 'good' })).toBe(true);
  });

  it('sorts by name case-insensitively and by score with unscored last', () => {
    expect(sortProducts(rows, { key: 'name', direction: 'asc' }).map((r) => r.product.name)).toEqual(['alpha', 'Beta', 'Gamma']);
    expect(sortProducts(rows, { key: 'score', direction: 'desc' }).map((r) => r.product.id)).toEqual(['a', 'b', 'c']);
    expect(sortProducts(rows, { key: 'score', direction: 'asc' }).map((r) => r.product.id)).toEqual(['b', 'a', 'c']);
  });

  it('builds domain cards with counts and mean scores', () => {
    const cards = domainCards(domains, rows.map((r) => r.product));
    expect(cards.map((c) => [c.id, c.count])).toEqual([['', 3], ['d1', 2], ['d2', 1]]);
    expect(cards[0]).toMatchObject({ name: 'All domains', score: 77.5, unscored: 1 });
    expect(cards[2]).toMatchObject({ score: null, unscored: 1 });
  });
});

describe('tables', () => {
  const tables = [
    table({ id: '1', name: 'beta_line', schema: 'x_mart', score: 70, previousScore: 75, rowCount: 5 }),
    table({ id: '2', name: 'alpha_event', schema: 'x_lake', score: null, previousScore: null, rowCount: 50 }),
    table({ id: '3', name: 'gamma_status', schema: 'x_lake', score: 99, previousScore: 90, rowCount: 1 }),
  ];

  it('searches table and schema names', () => {
    expect(filterTables(tables, 'lake').map((t) => t.id)).toEqual(['2', '3']);
    expect(filterTables(tables, 'x_mart.beta').map((t) => t.id)).toEqual(['1']);
  });

  it('sorts by score, change and rows', () => {
    expect(sortTables(tables, { key: 'score', direction: 'asc' }).map((t) => t.id)).toEqual(['1', '3', '2']);
    expect(sortTables(tables, { key: 'delta', direction: 'desc' }).map((t) => t.id)).toEqual(['3', '1', '2']);
    expect(sortTables(tables, { key: 'rowCount', direction: 'desc' }).map((t) => t.id)).toEqual(['2', '1', '3']);
  });
});

describe('rules', () => {
  const rows = toRuleRows([
    table({ id: 't1', name: 'alpha_header', rules: [rule({ code: 'C2', passRate: 50, status: 'fail', failingRecords: 900, field: 'site_code' })] }),
    table({
      id: 't2', name: 'beta_line',
      rules: [rule({ code: 'C1', passRate: 95, status: 'warning', dimension: 'Validity' }), rule({ code: 'C3', passRate: 100 })],
    }),
  ]);

  it('flattens rules with their table', () => {
    expect(rows.map((r) => [r.rule.code, r.tableName])).toEqual([['C2', 'alpha_header'], ['C1', 'beta_line'], ['C3', 'beta_line']]);
  });

  it('filters by status, dimension and search', () => {
    expect(filterRuleRows(rows, { ...EMPTY_RULE_FILTER, status: 'fail' }).map((r) => r.rule.code)).toEqual(['C2']);
    expect(filterRuleRows(rows, { ...EMPTY_RULE_FILTER, dimension: 'Validity' }).map((r) => r.rule.code)).toEqual(['C1']);
    expect(filterRuleRows(rows, { ...EMPTY_RULE_FILTER, search: 'site' }).map((r) => r.rule.code)).toEqual(['C2']);
    expect(filterRuleRows(rows, { ...EMPTY_RULE_FILTER, search: 'beta' })).toHaveLength(2);
  });

  it('sorts by pass rate, code and failing records', () => {
    expect(sortRuleRows(rows, { key: 'passRate', direction: 'asc' }).map((r) => r.rule.code)).toEqual(['C2', 'C1', 'C3']);
    expect(sortRuleRows(rows, { key: 'code', direction: 'desc' }).map((r) => r.rule.code)).toEqual(['C3', 'C2', 'C1']);
    expect(sortRuleRows(rows, { key: 'failingRecords', direction: 'desc' })[0].rule.code).toBe('C2');
  });
});
