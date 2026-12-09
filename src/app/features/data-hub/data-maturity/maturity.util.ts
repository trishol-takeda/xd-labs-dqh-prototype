import { DhDomain, DhMaturityAssessment, DhMaturityLevel, DhProduct } from '../core/data-hub.model';
import { MATURITY_GAP_LEVEL, MATURITY_LEVEL_BY_NUMBER, MaturityTone } from './maturity.constants';

/** One assessed data product, as a heatmap row. */
export interface MaturityProductRow {
  readonly productId: string;
  readonly name: string;
  readonly subDomain: string;
  readonly assessedAt: string;
  /** Level per capability; null where the assessment did not score it. */
  readonly levels: Readonly<Record<string, DhMaturityLevel | null>>;
  /** Mean of the scored levels, one decimal place. */
  readonly overall: number | null;
}

/** A domain row: its products and the per-capability average over them. */
export interface MaturityDomainRow {
  readonly domainId: string;
  readonly name: string;
  readonly products: readonly MaturityProductRow[];
  readonly averages: Readonly<Record<string, number | null>>;
  readonly overall: number | null;
}

export interface MaturityFilters {
  readonly search: string;
  readonly domainId: string;
  /** Overall level (rounded) a product must sit at; null for any. */
  readonly level: DhMaturityLevel | null;
  /** Only products with at least one capability at a gap level. */
  readonly gapsOnly: boolean;
}

export const NO_MATURITY_FILTERS: MaturityFilters = { search: '', domainId: '', level: null, gapsOnly: false };

export interface CapabilityAverage {
  readonly capability: string;
  readonly average: number;
}

export interface MaturitySummary {
  readonly productCount: number;
  readonly domainCount: number;
  readonly overall: number | null;
  /** Products per rounded overall level, level 1 first. */
  readonly distribution: readonly { readonly level: DhMaturityLevel; readonly count: number }[];
  readonly strongest: CapabilityAverage | null;
  readonly weakest: CapabilityAverage | null;
  readonly lastAssessedAt: string | null;
}

/** Mean to one decimal place, or null for no values. */
export function mean(values: readonly number[]): number | null {
  if (!values.length) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}

/** The level an average reads as: rounded and kept within 1–5. */
export function levelOf(value: number | null): DhMaturityLevel | null {
  if (value === null || Number.isNaN(value)) return null;
  return Math.min(5, Math.max(1, Math.round(value))) as DhMaturityLevel;
}

function isLevel(value: unknown): value is DhMaturityLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/** Per-capability averages over a set of product rows. */
export function capabilityAverages(products: readonly MaturityProductRow[], capabilities: readonly string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const c of capabilities) {
    out[c] = mean(products.map((p) => p.levels[c]).filter(isLevel));
  }
  return out;
}

function domainRow(domainId: string, name: string, products: readonly MaturityProductRow[], capabilities: readonly string[]): MaturityDomainRow {
  const averages = capabilityAverages(products, capabilities);
  return {
    domainId,
    name,
    products,
    averages,
    overall: mean(Object.values(averages).filter((v): v is number => v !== null)),
  };
}

/**
 * Builds the domain → product tree. Domains keep the store's order and products sort by name;
 * an assessment for an unknown product is skipped, and a domain with no assessed product is left out.
 */
export function buildMaturityTree(
  assessments: readonly DhMaturityAssessment[],
  products: readonly DhProduct[],
  domains: readonly DhDomain[],
  capabilities: readonly string[],
): MaturityDomainRow[] {
  const productIndex = new Map(products.map((p) => [p.id, p]));
  const byDomain = new Map<string, MaturityProductRow[]>();
  for (const a of assessments) {
    const product = productIndex.get(a.productId);
    if (!product) continue;
    const levels: Record<string, DhMaturityLevel | null> = {};
    for (const c of capabilities) {
      const v = a.levels[c];
      levels[c] = isLevel(v) ? v : null;
    }
    const row: MaturityProductRow = {
      productId: product.id,
      name: product.name,
      subDomain: product.subDomain,
      assessedAt: a.assessedAt,
      levels,
      overall: mean(Object.values(levels).filter(isLevel)),
    };
    const list = byDomain.get(product.domainId) ?? [];
    list.push(row);
    byDomain.set(product.domainId, list);
  }

  const order = [...domains.map((d) => d.id), ...[...byDomain.keys()].filter((id) => !domains.some((d) => d.id === id))];
  return order
    .filter((id) => byDomain.has(id))
    .map((id) => {
      const rows = [...(byDomain.get(id) ?? [])].sort((a, b) => a.name.localeCompare(b.name));
      return domainRow(id, domains.find((d) => d.id === id)?.name ?? id, rows, capabilities);
    });
}

export function hasGap(product: MaturityProductRow): boolean {
  return Object.values(product.levels).some((v) => v !== null && v <= MATURITY_GAP_LEVEL);
}

export function filtersActive(filters: MaturityFilters): boolean {
  return !!(filters.search.trim() || filters.domainId || filters.level !== null || filters.gapsOnly);
}

/** Keeps the products that match; domain averages are recomputed over what is left, and empty domains drop out. */
export function filterMaturityTree(
  tree: readonly MaturityDomainRow[],
  filters: MaturityFilters,
  capabilities: readonly string[],
): MaturityDomainRow[] {
  if (!filtersActive(filters)) return [...tree];
  const needle = filters.search.trim().toLowerCase();
  return tree
    .filter((d) => !filters.domainId || d.domainId === filters.domainId)
    .map((d) => {
      const products = d.products.filter(
        (p) =>
          (!needle || p.name.toLowerCase().includes(needle) || p.subDomain.toLowerCase().includes(needle)) &&
          (filters.level === null || levelOf(p.overall) === filters.level) &&
          (!filters.gapsOnly || hasGap(p)),
      );
      return products.length === d.products.length ? d : domainRow(d.domainId, d.name, products, capabilities);
    })
    .filter((d) => d.products.length > 0);
}

/** Headline figures for the summary, over every product in the tree. */
export function summariseMaturity(tree: readonly MaturityDomainRow[], capabilities: readonly string[]): MaturitySummary {
  const products = tree.flatMap((d) => d.products);
  const averages = capabilityAverages(products, capabilities);
  const ranked = capabilities
    .map((capability) => ({ capability, average: averages[capability] }))
    .filter((c): c is CapabilityAverage => c.average !== null);
  const strongest = ranked.reduce<CapabilityAverage | null>((best, c) => (!best || c.average > best.average ? c : best), null);
  const weakest = ranked.reduce<CapabilityAverage | null>((worst, c) => (!worst || c.average < worst.average ? c : worst), null);
  const levels: DhMaturityLevel[] = [1, 2, 3, 4, 5];
  return {
    productCount: products.length,
    domainCount: tree.length,
    overall: mean(products.map((p) => p.overall).filter((v): v is number => v !== null)),
    distribution: levels.map((level) => ({ level, count: products.filter((p) => levelOf(p.overall) === level).length })),
    strongest,
    weakest: ranked.length > 1 ? weakest : null,
    lastAssessedAt: products.reduce<string | null>((latest, p) => (!latest || p.assessedAt > latest ? p.assessedAt : latest), null),
  };
}

/** A copy of the set with the id added if absent, removed if present. */
export function toggleId(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** "3.4" for an average, "3" for a whole level, "–" for none. */
export function formatLevel(value: number | null, aggregate = false): string {
  if (value === null) return '–';
  return aggregate ? value.toFixed(1) : String(value);
}

/** What one heatmap cell shows: the number, its tone, and the words a screen reader and tooltip use. */
export interface MaturityCell {
  readonly text: string;
  readonly tone: MaturityTone | 'none';
  readonly level: DhMaturityLevel | null;
  /** E.g. "level 3, Defined" or "average 3.4, Defined"; "not assessed" when empty. */
  readonly label: string;
}

export function maturityCell(value: number | null, aggregate = false): MaturityCell {
  const level = levelOf(value);
  if (level === null) return { text: '–', tone: 'none', level: null, label: 'not assessed' };
  const def = MATURITY_LEVEL_BY_NUMBER[level];
  const text = formatLevel(value, aggregate);
  return { text, tone: def.tone, level, label: `${aggregate ? 'average' : 'level'} ${text}, ${def.name}` };
}
