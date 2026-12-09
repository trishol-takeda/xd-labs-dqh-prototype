import { describe, expect, it } from 'vitest';
import { buildDataHubCatalogue, dhBand, dhDomainScore } from './data-hub.seed';

describe('buildDataHubCatalogue', () => {
  const catalogue = buildDataHubCatalogue();

  it('is deterministic for a seed', () => {
    expect(buildDataHubCatalogue()).toEqual(catalogue);
    expect(buildDataHubCatalogue(1)).not.toEqual(catalogue);
  });

  it('links every product, table and pipeline consistently', () => {
    const tableIds = new Set(catalogue.tables.map((t) => t.id));
    const productIds = new Set(catalogue.products.map((p) => p.id));
    const domainIds = new Set(catalogue.domains.map((d) => d.id));
    catalogue.products.forEach((p) => {
      expect(domainIds.has(p.domainId)).toBe(true);
      p.tableIds.forEach((id) => expect(tableIds.has(id)).toBe(true));
    });
    catalogue.pipelines.forEach((pl) => expect(productIds.has(pl.productId)).toBe(true));
    catalogue.maturity.forEach((m) => expect(productIds.has(m.productId)).toBe(true));
    expect(new Set(catalogue.products.map((p) => p.id)).size).toBe(catalogue.products.length);
  });

  it('keeps scores within 0–100 and unscored products null', () => {
    catalogue.products.forEach((p) => {
      if (p.score === null) expect(p.previousScore).toBeNull();
      else expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score ?? 0).toBeLessThanOrEqual(100);
    });
  });

  it('uses only sample people', () => {
    catalogue.products.forEach((p) => expect(p.trustee === null || p.trustee.startsWith('Sample trustee')).toBe(true));
    catalogue.pipelines.forEach((pl) => expect(pl.owner.startsWith('Sample owner')).toBe(true));
  });

  it('averages a domain over its scored products', () => {
    const domain = catalogue.domains[0];
    const scored = catalogue.products.filter((p) => p.domainId === domain.id && p.score !== null);
    const mean = scored.reduce((s, p) => s + (p.score ?? 0), 0) / scored.length;
    expect(dhDomainScore(catalogue, domain.id)).toBeCloseTo(mean, 1);
  });
});

describe('dhBand', () => {
  it('bands scores', () => {
    expect(dhBand(null)).toBe('unscored');
    expect(dhBand(69.9)).toBe('critical');
    expect(dhBand(70)).toBe('warning');
    expect(dhBand(90)).toBe('good');
  });
});
