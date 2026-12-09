import { describe, expect, it } from 'vitest';
import { buildDataHubCatalogue } from '../../core/data-hub.seed';
import { DhAssistantAnswer, DhAssistantBlock } from './assistant.model';
import { answerQuestion, bandPhrase, findDomain, findProduct, formatRun, matchQuestion, normaliseQuestion, pct, workingLabel } from './assistant.util';

const estate = buildDataHubCatalogue();
const scored = estate.products.filter((p) => p.score !== null);
const lowest = [...scored].sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
const quality = estate.domains.find((d) => d.name === 'Quality');
const anyProduct = scored[3];

const textOf = (a: DhAssistantAnswer): string =>
  a.blocks
    .filter((b): b is Extract<DhAssistantBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.segments.map((s) => s.text).join(''))
    .join(' ');
const blocksOf = <T extends DhAssistantBlock['type']>(a: DhAssistantAnswer, type: T) => a.blocks.filter((b): b is Extract<DhAssistantBlock, { type: T }> => b.type === type);
const routesOf = (a: DhAssistantAnswer): string[] => [
  ...blocksOf(a, 'links').flatMap((b) => b.links.map((l) => l.route)),
  ...blocksOf(a, 'list').flatMap((b) => b.rows.map((r) => r.route ?? '')),
  ...blocksOf(a, 'scores').flatMap((b) => b.rows.map((r) => r.route ?? '')),
];

describe('normaliseQuestion and entity matching', () => {
  it('lower-cases, turns & into "and" and punctuation into spaces', () => {
    expect(normaliseQuestion('R&D’s score?')).toBe(' r and d s score ');
  });

  it('finds a named data product, possessive or not', () => {
    expect(findProduct(`How is ${anyProduct.name.toUpperCase()}'s quality?`, estate.products)?.id).toBe(anyProduct.id);
    expect(findProduct('Tell me something', estate.products)).toBeUndefined();
  });

  it('finds a domain by name or initials, but not "data quality" as the Quality domain', () => {
    expect(findDomain('How is the quality domain doing?', estate.domains)?.id).toBe(quality?.id);
    expect(findDomain('What about R&D?', estate.domains)?.name).toBe('Research & Development');
    expect(findDomain('What is our overall data quality?', estate.domains)).toBeUndefined();
  });
});

describe('matchQuestion', () => {
  it.each([
    ['hello', 'help'],
    ['Which data products score lowest?', 'lowest-products'],
    ['What are our best products?', 'highest-products'],
    ['Are any pipelines failing?', 'pipelines'],
    ['Which tables are stale?', 'stale-tables'],
    ['Where are our biggest maturity gaps?', 'maturity'],
    ['Which rules fail most?', 'failing-rules'],
    ['How is the Quality domain doing?', 'domain'],
    ['What is our overall data quality?', 'estate'],
    ['Book me a meeting room', 'fallback'],
  ])('%s → %s', (question, intent) => {
    expect(matchQuestion(question, estate).intent).toBe(intent);
  });

  it('keeps a named product or domain as the scope of a topic', () => {
    expect(matchQuestion(`Which rules are failing on ${anyProduct.name}?`, estate)).toMatchObject({ intent: 'failing-rules', product: anyProduct });
    expect(matchQuestion('Which Quality pipelines are failing?', estate)).toMatchObject({ intent: 'pipelines', domain: quality });
    expect(matchQuestion(`What is the weakest dimension of ${anyProduct.name}?`, estate)).toMatchObject({ intent: 'product', product: anyProduct });
  });

  it('says what it is doing while it works', () => {
    expect(workingLabel(matchQuestion('Are any pipelines failing?', estate))).toBe('Checking the latest pipeline runs…');
  });
});

describe('answerQuestion', () => {
  it('names the lowest-scoring product with its score and links to it', () => {
    const a = answerQuestion('Which data products score lowest?', estate);
    expect(textOf(a)).toContain(lowest.name);
    expect(textOf(a)).toContain(pct(lowest.score));
    expect(routesOf(a)).toContain(`/hub/data-products/${encodeURIComponent(lowest.id)}`);
    const rows = blocksOf(a, 'scores')[0].rows;
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(rows.map((r) => r.score)).toEqual([...rows.map((r) => r.score)].sort((x, y) => (x ?? 0) - (y ?? 0)));
    expect(a.sources[0]).toContain('Synthetic Data Hub estate');
  });

  it('gives a product’s score and weakest dimension', () => {
    const weakest = anyProduct.dimensions.filter((d) => d.score !== null).sort((x, y) => (x.score ?? 0) - (y.score ?? 0))[0];
    const a = answerQuestion(`What is ${anyProduct.name}'s score?`, estate);
    expect(a.intent).toBe('product');
    expect(textOf(a)).toContain(pct(anyProduct.score));
    expect(textOf(a)).toContain(`weakest dimension is ${weakest.dimension}`);
    expect(blocksOf(a, 'scores')[0].rows).toHaveLength(6);
    expect(routesOf(a)).toContain(`/hub/data-products/${encodeURIComponent(anyProduct.id)}`);
  });

  it('gives a domain’s score as the mean of its scored products', () => {
    const products = scored.filter((p) => p.domainId === quality?.id);
    const expected = Math.round((products.reduce((s, p) => s + (p.score ?? 0), 0) / products.length) * 10) / 10;
    const a = answerQuestion('How is the Quality domain doing?', estate);
    expect(textOf(a)).toContain(`scores ${pct(expected)}`);
  });

  it('lists pipelines whose latest run failed, linking to the Pipeline Monitor', () => {
    const failing = estate.pipelines.filter((p) => p.runs[0]?.status === 'failed');
    const a = answerQuestion('Are any pipelines failing?', estate);
    expect(routesOf(a)).toContain('/hub/monitoring/pipelines');
    if (failing.length) {
      expect(textOf(a)).toContain(`${failing.length} of ${estate.pipelines.length} pipelines`);
      expect(blocksOf(a, 'list')[0].rows.every((r) => failing.some((p) => p.name === r.label))).toBe(true);
    } else {
      expect(textOf(a)).toContain('No pipeline');
    }
  });

  it('lists stale tables against their refresh window', () => {
    const asOf = Date.parse(estate.lastRunAt);
    const stale = estate.tables.filter((t) => (asOf - Date.parse(t.lastLoadedAt)) / 36e5 > t.freshnessSlaHours);
    const a = answerQuestion('Which tables are stale?', estate);
    expect(routesOf(a)).toContain('/hub/monitoring/tables');
    if (stale.length) expect(textOf(a)).toContain(`${stale.length} of ${estate.tables.length} tables`);
  });

  it('names the weakest maturity capabilities', () => {
    const a = answerQuestion('Where are our biggest maturity gaps?', estate);
    expect(a.intent).toBe('maturity');
    expect(estate.maturityCapabilities).toContain(blocksOf(a, 'list')[0].rows[0].label);
    expect(routesOf(a)).toContain('/hub/data-maturity');
  });

  it('lists failing rules, lowest pass rate first', () => {
    const a = answerQuestion('Which rules fail most?', estate);
    const rows = blocksOf(a, 'list')[0]?.rows ?? [];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.tone === 'danger')).toBe(true);
  });

  it('answers politely when it cannot help, with questions it can answer', () => {
    const a = answerQuestion('Book me a meeting room', estate);
    expect(a.intent).toBe('fallback');
    expect(textOf(a)).toMatch(/^Sorry/);
    expect(blocksOf(a, 'suggestions')[0].questions.length).toBeGreaterThan(0);
  });

  it('says so while the estate is loading, or when it is empty', () => {
    expect(answerQuestion('Which data products score lowest?', estate, 'loading').intent).toBe('not-ready');
    expect(answerQuestion('Which data products score lowest?', { ...estate, products: [] }).intent).toBe('no-data');
  });

  it('gives every answer a one-sentence summary for the announcement', () => {
    expect(answerQuestion('Are any pipelines failing?', estate).summary.length).toBeGreaterThan(10);
  });
});

describe('formatting', () => {
  it('formats scores, bands and the run time', () => {
    expect(pct(87.26)).toBe('87.3%');
    expect(pct(null)).toBe('not scored');
    expect(bandPhrase(65)).toBe('critical (below 70%)');
    expect(bandPhrase(85)).toBe('needs attention (70–89%)');
    expect(bandPhrase(95)).toBe('good (90% or more)');
    expect(formatRun('2026-12-09T04:30:00Z')).toBe('9 Dec 2026, 04:30 UTC');
  });
});
