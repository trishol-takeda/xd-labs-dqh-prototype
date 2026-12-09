import { DhCatalogue, DhDomain, DhPipeline, DhProduct, DhTable } from '../../core/data-hub.model';
import { dhBand } from '../../core/data-hub.seed';
import {
  DH_BAND_TONE,
  DhAssistantAnswer,
  DhAssistantBlock,
  DhAssistantIntent,
  DhAssistantLink,
  DhAssistantListRow,
  DhAssistantSegment,
  DhAssistantTone,
} from './assistant.model';

/**
 * Ask Data Hub, simulated: no AI service is connected. A question is matched to an intent with plain
 * keyword rules, and the answer is worked out from the synthetic estate the tabs show, so every figure
 * agrees with the screens it links to.
 */

/** What the panel's estate looks like; the DataHubStore's signals, read at answer time. */
export type DhAssistantEstate = Pick<DhCatalogue, 'lastRunAt' | 'domains' | 'products' | 'tables' | 'pipelines' | 'maturity' | 'maturityCapabilities'>;

export type DhAssistantEstateStatus = 'loading' | 'ready' | 'error';

/** Starter questions, shown before the first question and after an answer the assistant cannot give. */
export const DH_ASSISTANT_SUGGESTIONS: readonly string[] = [
  'Which data products score lowest?',
  'Are any pipelines failing?',
  'Which tables are stale?',
  'Where are our biggest maturity gaps?',
  'How is the Quality domain doing?',
];

/** How long the simulated assistant "thinks" before it answers. */
export const DH_ASSISTANT_THINKING_MS = 700;

export const DH_ASSISTANT_ROUTES = {
  products: '/hub/data-products',
  product: (id: string) => `/hub/data-products/${encodeURIComponent(id)}`,
  pipelines: '/hub/monitoring/pipelines',
  tables: '/hub/monitoring/tables',
  maturity: '/hub/data-maturity',
  home: '/hub/home',
} as const;

const MAX_ROWS = 5;

export interface DhAssistantMatch {
  readonly intent: DhAssistantIntent;
  readonly product?: DhProduct;
  readonly domain?: DhDomain;
}

/** Lower case, `&` as "and", punctuation (apostrophes too) as spaces, padded so whole words match. */
export function normaliseQuestion(text: string): string {
  const plain = text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

const has = (q: string, pattern: RegExp): boolean => pattern.test(q);

const PATTERNS = {
  help: /^ (hi|hello|hey|help)( there)? $| what can you | how do i use | what do you (do|know) | help me /,
  pipelines: / (pipelines?|ingests?|ingestion|jobs?|loads? failing|runs? failing|failed runs?) /,
  stale: / (stale|fresh|freshness|late|overdue|out of date|outdated|sla|not loaded|old data|up to date) /,
  maturity: / (maturity|mature|capabilit(y|ies)|maturity gaps?) /,
  rules: / rules? /,
  lowest: / (lowest|worst|weakest|bottom|poorest|poor|critical|at risk|attention|struggling|least|below) /,
  highest: / (highest|best|top|strongest|leading) /,
  estate: / (overall|estate|average|summary|summarise|summarize|everything|how are we|how is it going|health|healthy|score|doing) /,
};

/** The data product named in the question, longest name first so "Order Bookings" beats "Orders". */
export function findProduct(question: string, products: readonly DhProduct[]): DhProduct | undefined {
  const q = normaliseQuestion(question);
  return [...products].sort((a, b) => b.name.length - a.name.length).find((p) => q.includes(normaliseQuestion(p.name)));
}

/** The domain named in the question ("data quality" is the subject, not the Quality domain). */
export function findDomain(question: string, domains: readonly DhDomain[]): DhDomain | undefined {
  const q = normaliseQuestion(question).replace(/ data quality /g, ' ');
  return domains.find((d) => {
    const name = normaliseQuestion(d.name);
    const words = name.trim().split(' ');
    const initials = words.length === 3 && words[1] === 'and' ? ` ${words[0][0]} and ${words[2][0]} ` : null;
    return q.includes(name) || (initials !== null && q.includes(initials));
  });
}

/** Which question this is, and what it is about. */
export function matchQuestion(question: string, estate: DhAssistantEstate): DhAssistantMatch {
  const q = normaliseQuestion(question);
  const product = findProduct(question, estate.products);
  const domain = product ? undefined : findDomain(question, estate.domains);
  const about = { ...(product ? { product } : {}), ...(domain ? { domain } : {}) };

  if (has(q, PATTERNS.help) && !product && !domain) return { intent: 'help' };
  if (has(q, PATTERNS.pipelines)) return { intent: 'pipelines', ...about };
  if (has(q, PATTERNS.stale)) return { intent: 'stale-tables', ...about };
  if (has(q, PATTERNS.maturity)) return { intent: 'maturity', ...about };
  if (has(q, PATTERNS.rules)) return { intent: 'failing-rules', ...about };
  if (product) return { intent: 'product', product };
  if (has(q, PATTERNS.lowest)) return { intent: 'lowest-products', ...about };
  if (has(q, PATTERNS.highest)) return { intent: 'highest-products', ...about };
  if (domain) return { intent: 'domain', domain };
  if (has(q, PATTERNS.estate)) return { intent: 'estate' };
  return { intent: 'fallback' };
}

/** What the panel says while it "works", before the answer is ready. */
export function workingLabel(match: DhAssistantMatch): string {
  const scope = match.product?.name ?? match.domain?.name;
  switch (match.intent) {
    case 'pipelines':
      return `Checking the latest pipeline runs${scope ? ` for ${scope}` : ''}…`;
    case 'stale-tables':
      return 'Comparing last loads with each table’s refresh window…';
    case 'maturity':
      return 'Reading the maturity assessments…';
    case 'failing-rules':
      return 'Looking through the latest rule results…';
    case 'product':
      return `Reading ${scope}’s latest run…`;
    case 'domain':
      return `Scoring the ${scope} domain…`;
    case 'lowest-products':
    case 'highest-products':
    case 'estate':
      return 'Ranking data product scores…';
    default:
      return 'Thinking…';
  }
}

/** The answer to a question, from the estate as it is now. */
export function answerQuestion(question: string, estate: DhAssistantEstate, status: DhAssistantEstateStatus = 'ready'): DhAssistantAnswer {
  if (status !== 'ready') {
    return answer(
      'not-ready',
      [text(status === 'error' ? 'The Data Hub results did not load, so I have nothing to answer from. Try reloading the page.' : 'The Data Hub results are still loading. Ask again in a moment.')],
      [],
    );
  }
  const match = matchQuestion(question, estate);
  if (match.intent === 'help') return helpAnswer();
  if (match.intent === 'fallback') return fallbackAnswer();
  if (!estate.products.length) {
    return answer(
      'no-data',
      [text('There are no data products in view right now, so there is nothing to answer from. If the prototype’s Empty screen state is on, switch back to Normal.')],
      [],
    );
  }
  const sources = [`Synthetic Data Hub estate · latest run ${formatRun(estate.lastRunAt)}`];
  switch (match.intent) {
    case 'pipelines':
      return pipelinesAnswer(estate, match, sources);
    case 'stale-tables':
      return staleAnswer(estate, match, sources);
    case 'maturity':
      return maturityAnswer(estate, match, sources);
    case 'failing-rules':
      return rulesAnswer(estate, match, sources);
    case 'product':
      return productAnswer(estate, match.product as DhProduct, sources);
    case 'lowest-products':
    case 'highest-products':
      return rankingAnswer(estate, match, sources);
    case 'domain':
      return domainAnswer(estate, match.domain as DhDomain, sources);
    default:
      return estateAnswer(estate, sources);
  }
}

// ---------- answers ----------

function helpAnswer(): DhAssistantAnswer {
  return answer(
    'help',
    [
      text(
        'I answer from the Data Hub’s synthetic estate: data product and domain scores, each product’s weakest dimension, failing rules, pipeline runs, table freshness and maturity gaps. Name a data product or a domain to narrow an answer.',
      ),
      { type: 'suggestions', questions: DH_ASSISTANT_SUGGESTIONS },
    ],
    [],
  );
}

function fallbackAnswer(): DhAssistantAnswer {
  return answer(
    'fallback',
    [
      text(
        'Sorry, I can’t answer that in this preview. I only know the Data Hub’s synthetic estate: scores, failing rules, pipeline runs, table freshness and maturity. Try one of these, or name a data product or domain.',
      ),
      { type: 'suggestions', questions: DH_ASSISTANT_SUGGESTIONS.slice(0, 4) },
    ],
    [],
  );
}

function pipelinesAnswer(estate: DhAssistantEstate, match: DhAssistantMatch, sources: string[]): DhAssistantAnswer {
  const scope = scopeLabel(match);
  const pipelines = estate.pipelines.filter((p) => inScope(match, p.productId, p.domainId));
  const failing = pipelines.filter((p) => p.runs[0]?.status === 'failed').sort((a, b) => failedRuns(b) - failedRuns(a));
  const delayed = pipelines.filter((p) => p.runs[0]?.status === 'delayed');
  const blocks: DhAssistantBlock[] = [];
  if (!failing.length) {
    blocks.push(
      text(
        [plain(`No pipeline’s latest run failed${scope}. `), strong(`${pipelines.length} pipelines`), plain(' checked.')],
        delayed.length ? [plain(' '), strong(`${delayed.length} ${plural(delayed.length, 'is', 'are')} delayed`), plain(', waiting for an upstream load.')] : [],
      ),
    );
  } else {
    blocks.push(
      text(
        [strong(`${failing.length} of ${pipelines.length} pipelines`), plain(` failed on their latest run${scope}.`)],
        delayed.length ? [plain(' '), strong(`${delayed.length} more ${plural(delayed.length, 'is', 'are')} delayed.`)] : [],
      ),
    );
    blocks.push({
      type: 'list',
      title: 'Latest run failed',
      rows: failing.slice(0, MAX_ROWS).map((p) => pipelineRow(estate, p)),
    });
    if (failing.length > MAX_ROWS) blocks.push(text(`And ${failing.length - MAX_ROWS} more in the Pipeline Monitor.`));
  }
  blocks.push(links({ label: 'Open Pipeline Monitor', route: DH_ASSISTANT_ROUTES.pipelines }));
  blocks.push({ type: 'suggestions', questions: ['Which tables are stale?', 'Which data products score lowest?'] });
  return answer('pipelines', blocks, sources);
}

function pipelineRow(estate: DhAssistantEstate, p: DhPipeline): DhAssistantListRow {
  const product = estate.products.find((x) => x.id === p.productId);
  const latest = p.runs[0];
  return {
    label: p.name,
    detail: [product?.name, latest?.message ?? 'Failed', `${failedRuns(p)} of ${p.runs.length} recent runs failed`].filter(Boolean).join(' · '),
    tone: 'danger',
    route: DH_ASSISTANT_ROUTES.pipelines,
  };
}

function staleAnswer(estate: DhAssistantEstate, match: DhAssistantMatch, sources: string[]): DhAssistantAnswer {
  const scope = scopeLabel(match);
  const asOf = Date.parse(estate.lastRunAt);
  const tables = estate.tables.filter((t) => inScope(match, t.productId, productDomain(estate, t.productId)));
  const stale = tables
    .map((t) => ({ t, age: Math.max(0, (asOf - Date.parse(t.lastLoadedAt)) / 36e5) }))
    .filter((x) => x.age > x.t.freshnessSlaHours)
    .sort((a, b) => b.age / b.t.freshnessSlaHours - a.age / a.t.freshnessSlaHours);
  const failedLoads = tables.filter((t) => t.lastLoadStatus === 'failed').length;
  const blocks: DhAssistantBlock[] = [];
  if (!stale.length) {
    blocks.push(text([plain(`Every table${scope} was loaded within its refresh window. `), strong(`${tables.length} tables`), plain(' checked.')]));
  } else {
    blocks.push(
      text([strong(`${stale.length} of ${tables.length} tables`), plain(` are stale${scope}: their last load is older than their refresh window. The most overdue:`)]),
    );
    blocks.push({
      type: 'list',
      title: 'Stale tables',
      rows: stale.slice(0, MAX_ROWS).map(({ t, age }) => ({
        label: `${t.schema}.${t.name}`,
        detail: `Last loaded ${formatHours(age)} ago · expected every ${formatSla(t.freshnessSlaHours)}`,
        tone: age > t.freshnessSlaHours * 2 ? 'danger' : 'warning',
        route: DH_ASSISTANT_ROUTES.tables,
      })),
    });
  }
  if (failedLoads) blocks.push(text([plain('Separately, '), strong(`${failedLoads} ${plural(failedLoads, 'table’s', 'tables’')} last load failed.`)]));
  blocks.push(links({ label: 'Open Data Table Monitor', route: DH_ASSISTANT_ROUTES.tables }));
  blocks.push({ type: 'suggestions', questions: ['Are any pipelines failing?'] });
  return answer('stale-tables', blocks, sources);
}

function maturityAnswer(estate: DhAssistantEstate, match: DhAssistantMatch, sources: string[]): DhAssistantAnswer {
  const capabilities = estate.maturityCapabilities;
  const maturitySources = [...sources, 'Maturity self-assessments, levels 1 (initial) to 5 (optimised)'];
  if (match.product) {
    const p = match.product;
    const assessment = estate.maturity.find((m) => m.productId === p.id);
    if (!assessment) {
      return answer('maturity', [text(`${p.name} has no maturity assessment yet.`), links({ label: `Open ${p.name}`, route: DH_ASSISTANT_ROUTES.product(p.id) })], maturitySources);
    }
    const levels = capabilities.map((c) => ({ c, level: assessment.levels[c] ?? 1 })).sort((a, b) => a.level - b.level);
    const avg = mean(levels.map((l) => l.level)) ?? 0;
    const weakest = levels[0];
    return answer(
      'maturity',
      [
        text([
          strong(p.name),
          plain(' is at an average maturity of '),
          strong(`level ${avg.toFixed(1)} of 5`),
          plain('. Its biggest gap is '),
          strong(weakest.c),
          plain(` (level ${weakest.level}).`),
        ]),
        { type: 'list', title: 'Maturity by capability', rows: levels.map(({ c, level }) => ({ label: c, detail: `Level ${level} of 5`, tone: levelTone(level) })) },
        links({ label: 'Open Data Maturity', route: DH_ASSISTANT_ROUTES.maturity }, { label: `Open ${p.name}`, route: DH_ASSISTANT_ROUTES.product(p.id) }),
      ],
      maturitySources,
    );
  }
  const scope = scopeLabel(match);
  const assessments = estate.maturity.filter((m) => inScope(match, m.productId, productDomain(estate, m.productId)));
  if (!assessments.length) return answer('maturity', [text(`No maturity assessments${scope} yet.`)], maturitySources);
  const byCapability = capabilities
    .map((c) => {
      const values = assessments.map((m) => m.levels[c] ?? 1);
      return { c, avg: mean(values) ?? 0, low: values.filter((v) => v <= 2).length };
    })
    .sort((a, b) => a.avg - b.avg);
  const [first, second] = byCapability;
  const weakestProducts = assessments
    .map((m) => ({ m, avg: mean(capabilities.map((c) => m.levels[c] ?? 1)) ?? 0, p: estate.products.find((x) => x.id === m.productId) }))
    .filter((x): x is { m: (typeof assessments)[number]; avg: number; p: DhProduct } => !!x.p)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 3);
  return answer(
    'maturity',
    [
      text([
        plain(`Across ${assessments.length} assessed data products${scope}, the biggest maturity gaps are `),
        strong(first.c),
        plain(` (average level ${first.avg.toFixed(1)})`),
        ...(second ? [plain(' and '), strong(second.c), plain(` (${second.avg.toFixed(1)})`)] : []),
        plain('.'),
      ]),
      {
        type: 'list',
        title: 'Weakest capabilities',
        rows: byCapability.slice(0, 3).map(({ c, avg, low }) => ({
          label: c,
          detail: `Average level ${avg.toFixed(1)} of 5 · ${low} ${plural(low, 'product', 'products')} at level 1–2`,
          tone: levelTone(avg),
          route: DH_ASSISTANT_ROUTES.maturity,
        })),
      },
      {
        type: 'list',
        title: 'Least mature data products',
        rows: weakestProducts.map(({ p, avg }) => ({ label: p.name, detail: `Average level ${avg.toFixed(1)} of 5`, tone: levelTone(avg), route: DH_ASSISTANT_ROUTES.product(p.id) })),
      },
      links({ label: 'Open Data Maturity', route: DH_ASSISTANT_ROUTES.maturity }),
    ],
    maturitySources,
  );
}

function rulesAnswer(estate: DhAssistantEstate, match: DhAssistantMatch, sources: string[]): DhAssistantAnswer {
  const scope = scopeLabel(match);
  const tables = estate.tables.filter((t) => inScope(match, t.productId, productDomain(estate, t.productId)));
  const failing = tables.flatMap((t) => t.rules.filter((r) => r.status === 'fail').map((r) => ({ r, t }))).sort((a, b) => a.r.passRate - b.r.passRate);
  const ruleCount = tables.reduce((n, t) => n + t.rules.length, 0);
  const blocks: DhAssistantBlock[] = [];
  if (!failing.length) {
    blocks.push(text([plain(`No rule is failing${scope}. `), strong(`${ruleCount} rules`), plain(' ran on the latest run.')]));
  } else {
    blocks.push(
      text([strong(`${failing.length} of ${ruleCount} rules`), plain(` are failing${scope} (below 90% of records passing). The ones with the lowest pass rate:`)]),
    );
    blocks.push({
      type: 'list',
      title: 'Failing rules',
      rows: failing.slice(0, MAX_ROWS).map(({ r, t }) => ({
        label: `${r.code} · ${r.description}`,
        detail: `${t.name} · ${pct(r.passRate)} pass · ${r.failingRecords.toLocaleString('en-GB')} failing records`,
        tone: 'danger',
        route: DH_ASSISTANT_ROUTES.product(t.productId),
      })),
    });
  }
  if (match.product) blocks.push(links({ label: `Open ${match.product.name}`, route: DH_ASSISTANT_ROUTES.product(match.product.id) }));
  else blocks.push(links({ label: 'Open Data Products', route: DH_ASSISTANT_ROUTES.products }));
  return answer('failing-rules', blocks, sources);
}

function productAnswer(estate: DhAssistantEstate, p: DhProduct, sources: string[]): DhAssistantAnswer {
  const domain = estate.domains.find((d) => d.id === p.domainId);
  const tables = p.tableIds.map((id) => estate.tables.find((t) => t.id === id)).filter((t): t is DhTable => !!t);
  const failingRules = tables.reduce((n, t) => n + t.rules.filter((r) => r.status === 'fail').length, 0);
  const blocks: DhAssistantBlock[] = [];
  if (p.score === null) {
    blocks.push(text([strong(p.name), plain(`${domain ? ` (${domain.name})` : ''} has no rules running yet, so it has no score.`)]));
  } else {
    const delta = p.previousScore === null ? null : Math.round((p.score - p.previousScore) * 10) / 10;
    const weakest = p.dimensions.filter((d) => d.score !== null).sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
    blocks.push(
      text([
        strong(p.name),
        plain(`${domain ? ` (${domain.name})` : ''} scores `),
        strong(pct(p.score)),
        plain(`, ${bandPhrase(p.score)}`),
        plain(delta === null || delta === 0 ? '.' : `, ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta).toFixed(1)} points on the previous run.`),
        ...(weakest ? [plain(' Its weakest dimension is '), strong(weakest.dimension), plain(' at '), strong(pct(weakest.score)), plain('.')] : []),
      ]),
    );
    blocks.push({
      type: 'scores',
      title: 'Score by dimension',
      rows: p.dimensions.map((d) => ({ label: d.dimension, score: d.score, ...(d.score === null ? { note: 'No rules' } : {}) })),
    });
    blocks.push(
      text([
        strong(`${failingRules} ${plural(failingRules, 'rule is', 'rules are')} failing`),
        plain(` on its ${tables.length} ${plural(tables.length, 'table', 'tables')}.`),
        ...(p.trustee ? [plain(` Trustee: ${p.trustee}.`)] : [plain(' No trustee is assigned.')]),
      ]),
    );
  }
  const pipelineFailed = estate.pipelines.some((pl) => pl.productId === p.id && pl.runs[0]?.status === 'failed');
  blocks.push(
    links(
      { label: `Open ${p.name}`, route: DH_ASSISTANT_ROUTES.product(p.id) },
      ...(pipelineFailed ? [{ label: 'Its pipeline failed: open Pipeline Monitor', route: DH_ASSISTANT_ROUTES.pipelines }] : []),
    ),
  );
  blocks.push({ type: 'suggestions', questions: [`Which rules are failing on ${p.name}?`, `What is the maturity of ${p.name}?`] });
  return answer('product', blocks, sources);
}

function rankingAnswer(estate: DhAssistantEstate, match: DhAssistantMatch, sources: string[]): DhAssistantAnswer {
  const lowest = match.intent === 'lowest-products';
  const scope = scopeLabel(match);
  const scored = estate.products
    .filter((p) => p.score !== null && inScope(match, p.id, p.domainId))
    .sort((a, b) => (lowest ? (a.score ?? 0) - (b.score ?? 0) : (b.score ?? 0) - (a.score ?? 0)));
  if (!scored.length) return answer(match.intent, [text(`No data product${scope} has a score yet.`)], sources);
  const first = scored[0];
  const critical = scored.filter((p) => dhBand(p.score) === 'critical').length;
  const blocks: DhAssistantBlock[] = [
    text([
      plain(`The ${lowest ? 'lowest' : 'highest'}-scoring data product${scope} is `),
      strong(first.name),
      plain(' at '),
      strong(pct(first.score)),
      plain(` (${bandPhrase(first.score)}).`),
      ...(lowest && critical ? [plain(' '), strong(`${critical} of ${scored.length}`), plain(' scored data products are below 70%.')] : []),
    ]),
    {
      type: 'scores',
      title: lowest ? `Lowest scores${scope}` : `Highest scores${scope}`,
      rows: scored.slice(0, MAX_ROWS).map((p) => ({ label: p.name, score: p.score, note: estate.domains.find((d) => d.id === p.domainId)?.name, route: DH_ASSISTANT_ROUTES.product(p.id) })),
    },
    links({ label: `Open ${first.name}`, route: DH_ASSISTANT_ROUTES.product(first.id) }, { label: 'Open Data Products', route: DH_ASSISTANT_ROUTES.products }),
    { type: 'suggestions', questions: [`What is the weakest dimension of ${first.name}?`, 'Are any pipelines failing?'] },
  ];
  return answer(match.intent, blocks, sources);
}

function domainAnswer(estate: DhAssistantEstate, domain: DhDomain, sources: string[]): DhAssistantAnswer {
  const products = estate.products.filter((p) => p.domainId === domain.id);
  const scored = products.filter((p) => p.score !== null).sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  const score = mean(scored.map((p) => p.score as number));
  const failingPipelines = estate.pipelines.filter((p) => p.domainId === domain.id && p.runs[0]?.status === 'failed').length;
  if (score === null) {
    return answer('domain', [text(`The ${domain.name} domain has ${products.length} data products, none of them scored yet.`)], sources);
  }
  const weakest = scored[0];
  return answer(
    'domain',
    [
      text([
        plain('The '),
        strong(domain.name),
        plain(' domain scores '),
        strong(pct(score)),
        plain(` across ${scored.length} scored data products, ${bandPhrase(score)}. Its lowest is `),
        strong(weakest.name),
        plain(` at ${pct(weakest.score)}.`),
        plain(failingPipelines ? ` ${failingPipelines} of its pipelines failed on their latest run.` : ' None of its pipelines failed on their latest run.'),
      ]),
      {
        type: 'scores',
        title: `Lowest in ${domain.name}`,
        rows: scored.slice(0, 3).map((p) => ({ label: p.name, score: p.score, note: p.subDomain, route: DH_ASSISTANT_ROUTES.product(p.id) })),
      },
      links({ label: `Open ${weakest.name}`, route: DH_ASSISTANT_ROUTES.product(weakest.id) }, { label: 'Open Data Products', route: DH_ASSISTANT_ROUTES.products }),
      { type: 'suggestions', questions: [`Which ${domain.name} pipelines are failing?`, `Where are the maturity gaps in ${domain.name}?`] },
    ],
    sources,
  );
}

function estateAnswer(estate: DhAssistantEstate, sources: string[]): DhAssistantAnswer {
  const scored = estate.products.filter((p) => p.score !== null);
  const score = mean(scored.map((p) => p.score as number));
  const counts = { critical: 0, warning: 0, good: 0 };
  scored.forEach((p) => {
    const band = dhBand(p.score);
    if (band !== 'unscored') counts[band] += 1;
  });
  const domains = estate.domains
    .map((d) => ({ d, score: mean(scored.filter((p) => p.domainId === d.id).map((p) => p.score as number)) }))
    .sort((a, b) => (a.score ?? 101) - (b.score ?? 101));
  return answer(
    'estate',
    [
      text([
        plain(`Across ${scored.length} scored data products, the average score is `),
        strong(pct(score)),
        plain('. '),
        strong(`${counts.critical} critical`),
        plain(` (below 70%), ${counts.warning} need attention (70–89%) and ${counts.good} are good (90% or more).`),
      ]),
      { type: 'scores', title: 'Score by domain', rows: domains.map(({ d, score: s }) => ({ label: d.name, score: s })) },
      links({ label: 'Open Data Products', route: DH_ASSISTANT_ROUTES.products }),
      { type: 'suggestions', questions: ['Which data products score lowest?', 'Where are our biggest maturity gaps?'] },
    ],
    sources,
  );
}

// ---------- helpers ----------

function answer(intent: DhAssistantIntent, blocks: DhAssistantBlock[], sources: string[]): DhAssistantAnswer {
  const first = blocks.find((b): b is Extract<DhAssistantBlock, { type: 'text' }> => b.type === 'text');
  return { intent, blocks, sources, summary: first ? first.segments.map((s) => s.text).join('') : '' };
}

const plain = (t: string): DhAssistantSegment => ({ text: t });
const strong = (t: string): DhAssistantSegment => ({ text: t, strong: true });

function text(content: string | DhAssistantSegment[], extra: DhAssistantSegment[] = []): DhAssistantBlock {
  return { type: 'text', segments: typeof content === 'string' ? [plain(content)] : [...content, ...extra] };
}

function links(...items: DhAssistantLink[]): DhAssistantBlock {
  return { type: 'links', links: items };
}

function scopeLabel(match: DhAssistantMatch): string {
  if (match.product) return ` for ${match.product.name}`;
  if (match.domain) return ` in ${match.domain.name}`;
  return '';
}

function inScope(match: DhAssistantMatch, productId: string, domainId: string | undefined): boolean {
  if (match.product) return productId === match.product.id;
  if (match.domain) return domainId === match.domain.id;
  return true;
}

function productDomain(estate: DhAssistantEstate, productId: string): string | undefined {
  return estate.products.find((p) => p.id === productId)?.domainId;
}

function failedRuns(p: DhPipeline): number {
  return p.runs.filter((r) => r.status === 'failed').length;
}

function mean(values: readonly number[]): number | null {
  return values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null;
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function levelTone(level: number): DhAssistantTone {
  if (level < 2.5) return 'danger';
  return level < 3.5 ? 'warning' : 'success';
}

/** `87.3%`, or `not scored`. */
export function pct(score: number | null): string {
  return score === null ? 'not scored' : `${score.toFixed(1)}%`;
}

/** The score's band in words, with its threshold, so meaning never rests on colour. */
export function bandPhrase(score: number | null): string {
  switch (dhBand(score)) {
    case 'critical':
      return 'critical (below 70%)';
    case 'warning':
      return 'needs attention (70–89%)';
    case 'good':
      return 'good (90% or more)';
    default:
      return 'not scored';
  }
}

export function bandTone(score: number | null): DhAssistantTone {
  return DH_BAND_TONE[dhBand(score)];
}

function formatHours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}

function formatSla(h: number): string {
  if (h === 1) return 'hour';
  if (h === 24) return 'day';
  if (h === 168) return 'week';
  return `${h} hours`;
}

/** `9 Dec 2026, 04:30 UTC`. */
export function formatRun(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'not known';
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).format(date);
  return `${day}, ${time} UTC`;
}
