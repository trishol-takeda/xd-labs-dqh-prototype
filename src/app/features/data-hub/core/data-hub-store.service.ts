import { Injectable, computed, inject, signal } from '@angular/core';
import { PrototypeConfig } from '../../../core/state/prototype-config.service';
import { DhCatalogue, DhDomain, DhPipeline, DhProduct, DhTable } from './data-hub.model';
import { buildDataHubCatalogue } from './data-hub.seed';

export type DhLoadStatus = 'loading' | 'ready' | 'error';

const LATENCY_MS = 400;

/**
 * One store for the Data Hub's synthetic estate. Loads once (with a short simulated latency),
 * and honours the prototype's Screen state switch: Loading, Error and Empty are demonstrable on every tab.
 */
@Injectable({ providedIn: 'root' })
export class DataHubStore {
  private readonly config = inject(PrototypeConfig);
  private readonly catalogue = signal<DhCatalogue | null>(null);
  private readonly loadStatus = signal<DhLoadStatus>('loading');
  private started = false;

  readonly status = computed<DhLoadStatus>(() => {
    const demo = this.config.demo();
    if (demo === 'loading') return 'loading';
    if (demo === 'error') return 'error';
    return this.loadStatus();
  });

  /** True while the Empty screen state is shown: every list reads as empty. */
  readonly isEmptyDemo = computed(() => this.config.demo() === 'empty');

  private readonly data = computed<DhCatalogue | null>(() => {
    const c = this.catalogue();
    if (!c || !this.isEmptyDemo()) return c;
    return { ...c, products: [], tables: [], pipelines: [], maturity: [] };
  });

  readonly lastRunAt = computed(() => this.data()?.lastRunAt ?? null);
  readonly domains = computed<readonly DhDomain[]>(() => this.data()?.domains ?? []);
  readonly products = computed<readonly DhProduct[]>(() => this.data()?.products ?? []);
  readonly tables = computed<readonly DhTable[]>(() => this.data()?.tables ?? []);
  readonly pipelines = computed<readonly DhPipeline[]>(() => this.data()?.pipelines ?? []);
  readonly maturity = computed(() => this.data()?.maturity ?? []);
  readonly maturityCapabilities = computed(() => this.data()?.maturityCapabilities ?? []);

  private readonly productIndex = computed(() => new Map(this.products().map((p) => [p.id, p])));
  private readonly tableIndex = computed(() => new Map(this.tables().map((t) => [t.id, t])));
  private readonly domainIndex = computed(() => new Map(this.domains().map((d) => [d.id, d])));

  /** Starts the first load; later calls do nothing unless the last load failed. */
  ensureLoaded(): void {
    if (this.started && this.loadStatus() !== 'error') return;
    this.started = true;
    void this.load();
  }

  async load(): Promise<void> {
    this.loadStatus.set('loading');
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    try {
      this.catalogue.set(buildDataHubCatalogue());
      this.loadStatus.set('ready');
    } catch {
      this.loadStatus.set('error');
    }
  }

  product(id: string): DhProduct | undefined {
    return this.productIndex().get(id);
  }

  table(id: string): DhTable | undefined {
    return this.tableIndex().get(id);
  }

  domain(id: string): DhDomain | undefined {
    return this.domainIndex().get(id);
  }

  tablesOf(product: DhProduct): DhTable[] {
    return product.tableIds.map((id) => this.table(id)).filter((t): t is DhTable => !!t);
  }
}
