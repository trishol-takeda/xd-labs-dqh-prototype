import {
  DhBand,
  DhCatalogue,
  DhDimension,
  DhDomain,
  DhMaturityAssessment,
  DhMaturityLevel,
  DhPipeline,
  DhPipelineRun,
  DhProduct,
  DhRule,
  DhRuleStatus,
  DhRunStatus,
  DhTable,
} from './data-hub.model';

/**
 * The Data Hub's synthetic estate. Generated from a fixed seed so every visitor sees the same numbers,
 * and so the Home, Data Products, Monitoring and Data Maturity tabs all describe one consistent estate.
 * Names are invented; people are "Sample trustee N" / "Sample owner N".
 */

export const DH_TODAY = '2026-12-09';
const LAST_RUN_AT = `${DH_TODAY}T04:30:00Z`;

export const DH_DIMENSIONS: readonly DhDimension[] = ['Completeness', 'Uniqueness', 'Validity', 'Consistency', 'Integrity', 'Timeliness'];

export const DH_MATURITY_CAPABILITIES: readonly string[] = [
  'Ownership',
  'Metadata',
  'Quality rules',
  'Monitoring',
  'Lineage',
  'Access & security',
  'Documentation',
];

const DOMAINS: readonly { name: string; code: string; subs: readonly string[]; products: readonly string[] }[] = [
  {
    name: 'Manufacturing',
    code: 'MFG',
    subs: ['Production', 'Maintenance', 'Engineering'],
    products: ['Batch Execution', 'Equipment Calibration', 'Line Throughput', 'Maintenance Work Orders', 'Process Parameters', 'Shift Handover'],
  },
  {
    name: 'Quality',
    code: 'QUA',
    subs: ['Quality Control', 'Quality Assurance'],
    products: ['Deviation Register', 'Lab Sample Results', 'CAPA Tracker', 'Stability Studies', 'Audit Findings'],
  },
  {
    name: 'Supply Chain',
    code: 'SCM',
    subs: ['Planning', 'Logistics', 'Procurement'],
    products: ['Demand Forecast', 'Inventory Positions', 'Shipment Tracking', 'Supplier Master', 'Purchase Orders', 'Cold Chain Events', 'Warehouse Moves'],
  },
  {
    name: 'Research & Development',
    code: 'RND',
    subs: ['Clinical', 'Discovery'],
    products: ['Study Milestones', 'Site Enrolment', 'Compound Library', 'Assay Results'],
  },
  {
    name: 'Commercial',
    code: 'COM',
    subs: ['Sales', 'Marketing'],
    products: ['Customer Accounts', 'Territory Alignment', 'Campaign Responses', 'Order Bookings'],
  },
  {
    name: 'Finance',
    code: 'FIN',
    subs: ['Controlling', 'Treasury'],
    products: ['Cost Centres', 'General Ledger Postings', 'Cash Positions'],
  },
];

const TABLE_SUFFIXES = ['header', 'line', 'event', 'master', 'snapshot', 'status', 'history', 'detail'];
const FIELDS = ['record_id', 'site_code', 'created_at', 'updated_at', 'status_code', 'owner_id', 'quantity', 'unit_of_measure', 'country_code', 'batch_no', 'material_id', 'amount'];
const RULE_TEXT: Readonly<Record<DhDimension, readonly string[]>> = {
  Completeness: ['{f} is filled in on every record', '{f} is present when the record is active'],
  Uniqueness: ['{f} appears only once per table', 'No duplicate {f} within a site'],
  Validity: ['{f} uses an allowed value', '{f} matches the expected format'],
  Consistency: ['{f} agrees with the source system', '{f} is the same across linked tables'],
  Integrity: ['{f} points to an existing master record', 'Every {f} has a parent record'],
  Timeliness: ['{f} is updated within the agreed window', '{f} is no older than one day'],
};
const RUN_MESSAGES = ['Source extract timed out', 'Schema change in source column', 'Upstream file not delivered', 'Warehouse capacity exceeded'];
const SCHEDULES = ['Daily 02:00 UTC', 'Daily 04:00 UTC', 'Every 6 hours', 'Hourly', 'Weekly, Monday 01:00 UTC'];
const TAGS = ['GxP', 'Critical', 'PII', 'Finance reporting', 'Self-service'];

/** mulberry32: small, fast, deterministic. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slug = (s: string): string => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const round1 = (n: number): number => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const isoHoursAgo = (hours: number): string => new Date(new Date(LAST_RUN_AT).getTime() - hours * 36e5).toISOString().slice(0, 19) + 'Z';

function ruleStatus(passRate: number): DhRuleStatus {
  if (passRate < 90) return 'fail';
  return passRate < 98 ? 'warning' : 'pass';
}

export function dhBand(score: number | null): DhBand {
  if (score === null) return 'unscored';
  if (score < 70) return 'critical';
  return score < 90 ? 'warning' : 'good';
}

function buildRules(r: () => number, tableId: string, domainCode: string, quality: number, counter: { n: number }): DhRule[] {
  const count = 3 + Math.floor(r() * 6);
  return Array.from({ length: count }, (_, i) => {
    const dimension = DH_DIMENSIONS[Math.floor(r() * DH_DIMENSIONS.length)];
    const field = FIELDS[Math.floor(r() * FIELDS.length)];
    const texts = RULE_TEXT[dimension];
    // Most rules are clean; the weaker the table, the more rules slip into warning or failure.
    const cleanChance = clamp((quality - 55) / 45, 0.25, 0.9);
    const roll = r();
    let passRate: number;
    if (roll < cleanChance) passRate = round1(98 + r() * 2);
    else if (roll < cleanChance + (1 - cleanChance) / 2) passRate = round1(90 + r() * 7.9);
    else passRate = round1(clamp(quality - 10 - r() * 35, 35, 89.9));
    counter.n += 1;
    return {
      id: `${tableId}-r${i + 1}`,
      code: `DH-${domainCode}-${String(counter.n).padStart(4, '0')}`,
      description: texts[Math.floor(r() * texts.length)].replace('{f}', field),
      field,
      dimension,
      passRate,
      status: ruleStatus(passRate),
      failingRecords: passRate >= 100 ? 0 : Math.round((100 - passRate) * (20 + r() * 400)),
    };
  });
}

function tableScore(rules: readonly DhRule[]): number | null {
  return rules.length ? round1(rules.reduce((s, x) => s + x.passRate, 0) / rules.length) : null;
}

function buildRuns(r: () => number, health: number): DhPipelineRun[] {
  return Array.from({ length: 10 }, (_, i) => {
    let status: DhRunStatus = r() * 100 < health ? 'succeeded' : 'failed';
    if (i === 0 && r() < 0.12) status = 'running';
    else if (i === 0 && r() < 0.08) status = 'delayed';
    return {
      id: `run-${i + 1}`,
      startedAt: isoHoursAgo(i * 24 + Math.floor(r() * 3)),
      durationMinutes: status === 'running' ? null : 6 + Math.round(r() * 50),
      status,
      message: status === 'failed' ? RUN_MESSAGES[Math.floor(r() * RUN_MESSAGES.length)] : status === 'delayed' ? 'Waiting for upstream load' : null,
    };
  });
}

function domainScoreOf(products: readonly DhProduct[], domainId: string): number | null {
  const scored = products.filter((p) => p.domainId === domainId && p.score !== null);
  return scored.length ? round1(scored.reduce((s, p) => s + (p.score ?? 0), 0) / scored.length) : null;
}

export function buildDataHubCatalogue(seed = 20261209): DhCatalogue {
  const r = rng(seed);
  const domains: DhDomain[] = [];
  const products: DhProduct[] = [];
  const tables: DhTable[] = [];
  const pipelines: DhPipeline[] = [];
  const maturity: DhMaturityAssessment[] = [];
  let trustee = 0;
  let owner = 0;

  DOMAINS.forEach((d) => {
    const domainId = slug(d.name);
    domains.push({ id: domainId, name: d.name, subDomains: d.subs });
    const counter = { n: 0 };
    const domainQuality = 72 + r() * 22;

    d.products.forEach((name, pi) => {
      const productId = `${domainId}--${slug(name)}`;
      const unscored = r() < 0.08;
      const quality = clamp(domainQuality + (r() - 0.5) * 30, 40, 99.5);
      const tableCount = 2 + Math.floor(r() * 4);
      const productTables: DhTable[] = Array.from({ length: tableCount }, (_, ti) => {
        const tname = `${slug(name).replace(/-/g, '_')}_${TABLE_SUFFIXES[(pi + ti) % TABLE_SUFFIXES.length]}`;
        const id = `${productId}--${tname}`;
        const rules = unscored ? [] : buildRules(r, id, d.code, quality, counter);
        const score = tableScore(rules);
        const sla = [1, 6, 24, 24, 24, 168][Math.floor(r() * 6)];
        const lateBy = r() < 0.15 ? sla * (1.5 + r()) : sla * r() * 0.9;
        const base = 5000 + Math.floor(r() * 900000);
        return {
          id,
          schema: `${d.code.toLowerCase()}_${['curated', 'lake', 'mart'][ti % 3]}`,
          name: tname,
          productId,
          rowCount: base,
          score,
          previousScore: score === null ? null : round1(clamp(score + (r() - 0.5) * 8, 0, 100)),
          rules,
          freshnessSlaHours: sla,
          lastLoadedAt: isoHoursAgo(lateBy),
          lastLoadStatus: r() < 0.1 ? 'failed' : 'succeeded',
          volumeHistory: Array.from({ length: 14 }, (_, k) => Math.round(base * (0.9 + r() * 0.15) * (k === 13 && r() < 0.15 ? 0.4 : 1))),
        };
      });
      tables.push(...productTables);

      const scores = productTables.map((t) => t.score).filter((s): s is number => s !== null);
      const score = scores.length ? round1(scores.reduce((s, x) => s + x, 0) / scores.length) : null;
      const previousScore = score === null ? null : round1(clamp(score + (r() - 0.55) * 6, 0, 100));
      const allRules = productTables.flatMap((t) => t.rules);
      const dimensions = DH_DIMENSIONS.map((dimension) => {
        const rs = allRules.filter((x) => x.dimension === dimension);
        return { dimension, score: rs.length ? round1(rs.reduce((s, x) => s + x.passRate, 0) / rs.length) : null };
      });
      const history = Array.from({ length: 12 }, (_, k) =>
        score === null ? null : k === 11 ? score : k === 10 ? previousScore : round1(clamp(score + (r() - 0.5) * 12 - (11 - k) * 0.3, 0, 100)),
      );
      const hasTrustee = r() > 0.1;
      if (hasTrustee) trustee += 1;
      products.push({
        id: productId,
        name,
        description: `Synthetic ${name.toLowerCase()} data for the ${d.name} domain, used to preview the Data Hub.`,
        domainId,
        subDomain: d.subs[pi % d.subs.length],
        trustee: hasTrustee ? `Sample trustee ${trustee}` : null,
        score,
        previousScore,
        history,
        dimensions,
        tableIds: productTables.map((t) => t.id),
        lastRunAt: score === null ? null : isoHoursAgo(Math.floor(r() * 20)),
        tags: TAGS.filter(() => r() < 0.25),
      });

      owner += 1;
      const health = 60 + r() * 40;
      pipelines.push({
        id: `pl-${d.code.toLowerCase()}-${pi + 1}`,
        name: `${d.code.toLowerCase()}_${slug(name).replace(/-/g, '_')}_ingest`,
        productId,
        domainId,
        schedule: SCHEDULES[Math.floor(r() * SCHEDULES.length)],
        owner: `Sample owner ${owner}`,
        tableIds: productTables.map((t) => t.id),
        runs: buildRuns(r, health),
      });

      const target = 1 + Math.floor(r() * 4);
      const levels: Record<string, DhMaturityLevel> = {};
      DH_MATURITY_CAPABILITIES.forEach((c) => {
        levels[c] = clamp(target + Math.round((r() - 0.5) * 2.4), 1, 5) as DhMaturityLevel;
      });
      maturity.push({ productId, assessedAt: isoHoursAgo(24 * (3 + Math.floor(r() * 60))), levels });
    });
  });

  return { lastRunAt: LAST_RUN_AT, domains, products, tables, pipelines, maturityCapabilities: DH_MATURITY_CAPABILITIES, maturity };
}

/** Mean score of a domain's scored products; null when none is scored. */
export function dhDomainScore(catalogue: DhCatalogue, domainId: string): number | null {
  return domainScoreOf(catalogue.products, domainId);
}
