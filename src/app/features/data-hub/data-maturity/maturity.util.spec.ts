import { describe, expect, it } from 'vitest';
import { DhDomain, DhMaturityAssessment, DhMaturityLevel, DhProduct } from '../core/data-hub.model';
import {
  NO_MATURITY_FILTERS,
  buildMaturityTree,
  filterMaturityTree,
  filtersActive,
  formatLevel,
  hasGap,
  levelOf,
  maturityCell,
  mean,
  summariseMaturity,
  toggleId,
} from './maturity.util';

const caps = ['Alpha', 'Beta'];
const domains: DhDomain[] = [
  { id: 'd1', name: 'Domain One', subDomains: ['S1'] },
  { id: 'd2', name: 'Domain Two', subDomains: ['S2'] },
  { id: 'd3', name: 'Domain Three', subDomains: [] },
];
const product = (id: string, name: string, domainId: string, subDomain = 'S1'): DhProduct => ({
  id, name, domainId, subDomain, description: '', trustee: null, score: null, previousScore: null, history: [], dimensions: [],
  tableIds: [], lastRunAt: null, tags: [],
});
const products = [product('p1', 'Zeta', 'd1'), product('p2', 'Eta', 'd1'), product('p3', 'Theta', 'd2', 'S2')];
const assess = (productId: string, a: DhMaturityLevel, b: DhMaturityLevel, at = '2026-11-01T00:00:00Z'): DhMaturityAssessment => ({
  productId, assessedAt: at, levels: { Alpha: a, Beta: b },
});
const assessments = [
  assess('p1', 1, 3, '2026-11-02T00:00:00Z'),
  assess('p2', 4, 4),
  assess('p3', 5, 5, '2026-12-01T00:00:00Z'),
  assess('ghost', 2, 2),
];
const tree = buildMaturityTree(assessments, products, domains, caps);

describe('mean and levelOf', () => {
  it('averages to one decimal place and is null for no values', () => {
    expect(mean([1, 2, 2])).toBe(1.7);
    expect(mean([])).toBeNull();
  });
  it('rounds an average to a level within 1–5', () => {
    expect(levelOf(2.4)).toBe(2);
    expect(levelOf(2.5)).toBe(3);
    expect(levelOf(0.2)).toBe(1);
    expect(levelOf(7)).toBe(5);
    expect(levelOf(null)).toBeNull();
  });
});

describe('buildMaturityTree', () => {
  it('groups by domain in store order, sorts products by name and drops unknown products and empty domains', () => {
    expect(tree.map((d) => d.domainId)).toEqual(['d1', 'd2']);
    expect(tree[0].products.map((p) => p.name)).toEqual(['Eta', 'Zeta']);
  });
  it('computes product overall and domain per-capability averages', () => {
    const zeta = tree[0].products.find((p) => p.productId === 'p1');
    expect(zeta?.overall).toBe(2);
    expect(tree[0].averages).toEqual({ Alpha: 2.5, Beta: 3.5 });
    expect(tree[0].overall).toBe(3);
  });
  it('records a missing capability as null and leaves it out of averages', () => {
    const t = buildMaturityTree([{ productId: 'p1', assessedAt: '', levels: { Alpha: 3 } }], products, domains, caps);
    expect(t[0].products[0].levels['Beta']).toBeNull();
    expect(t[0].products[0].overall).toBe(3);
    expect(t[0].averages['Beta']).toBeNull();
  });
});

describe('filterMaturityTree', () => {
  it('returns the tree unchanged with no filters', () => {
    expect(filtersActive(NO_MATURITY_FILTERS)).toBe(false);
    expect(filterMaturityTree(tree, NO_MATURITY_FILTERS, caps)).toEqual(tree);
  });
  it('filters by search, recomputing averages and dropping empty domains', () => {
    const out = filterMaturityTree(tree, { ...NO_MATURITY_FILTERS, search: 'zet' }, caps);
    expect(out.map((d) => d.domainId)).toEqual(['d1']);
    expect(out[0].averages).toEqual({ Alpha: 1, Beta: 3 });
  });
  it('matches sub-domain text too', () => {
    expect(filterMaturityTree(tree, { ...NO_MATURITY_FILTERS, search: 's2' }, caps).map((d) => d.domainId)).toEqual(['d2']);
  });
  it('filters by domain, overall level and gaps', () => {
    expect(filterMaturityTree(tree, { ...NO_MATURITY_FILTERS, domainId: 'd2' }, caps).map((d) => d.domainId)).toEqual(['d2']);
    expect(filterMaturityTree(tree, { ...NO_MATURITY_FILTERS, level: 4 }, caps).flatMap((d) => d.products.map((p) => p.productId))).toEqual(['p2']);
    expect(filterMaturityTree(tree, { ...NO_MATURITY_FILTERS, gapsOnly: true }, caps).flatMap((d) => d.products.map((p) => p.productId))).toEqual(['p1']);
  });
});

describe('hasGap', () => {
  it('flags a product with any capability at level 2 or below', () => {
    expect(hasGap(tree[0].products[1])).toBe(true);
    expect(hasGap(tree[0].products[0])).toBe(false);
  });
});

describe('summariseMaturity', () => {
  it('counts, averages, ranks capabilities and finds the latest assessment', () => {
    const s = summariseMaturity(tree, caps);
    expect(s.productCount).toBe(3);
    expect(s.domainCount).toBe(2);
    expect(s.overall).toBe(3.7);
    expect(s.distribution).toEqual([
      { level: 1, count: 0 }, { level: 2, count: 1 }, { level: 3, count: 0 }, { level: 4, count: 1 }, { level: 5, count: 1 },
    ]);
    expect(s.strongest).toEqual({ capability: 'Beta', average: 4 });
    expect(s.weakest).toEqual({ capability: 'Alpha', average: 3.3 });
    expect(s.lastAssessedAt).toBe('2026-12-01T00:00:00Z');
  });
  it('is empty for an empty tree', () => {
    const s = summariseMaturity([], caps);
    expect(s.productCount).toBe(0);
    expect(s.overall).toBeNull();
    expect(s.strongest).toBeNull();
    expect(s.lastAssessedAt).toBeNull();
  });
});

describe('toggleId and formatLevel', () => {
  it('adds or removes an id without mutating the input', () => {
    const a = new Set(['x']);
    expect([...toggleId(a, 'y')]).toEqual(['x', 'y']);
    expect([...toggleId(a, 'x')]).toEqual([]);
    expect([...a]).toEqual(['x']);
  });
  it('formats levels and averages', () => {
    expect(formatLevel(3)).toBe('3');
    expect(formatLevel(3, true)).toBe('3.0');
    expect(formatLevel(null)).toBe('–');
  });
});

describe('maturityCell', () => {
  it('describes a product level, a domain average and a missing value', () => {
    expect(maturityCell(5)).toEqual({ text: '5', tone: 'success', level: 5, label: 'level 5, Optimised' });
    expect(maturityCell(1.4, true)).toEqual({ text: '1.4', tone: 'danger', level: 1, label: 'average 1.4, Initial' });
    expect(maturityCell(null).tone).toBe('none');
    expect(maturityCell(null).label).toBe('not assessed');
  });
});
