import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { DataHubStore } from '../../core/data-hub-store.service';
import {
  DH_ALL_SUB_DOMAINS,
  DhDomainSummary,
  dhBandInfo,
  dhFilterRows,
  dhFormatScore,
  dhProductRow,
  dhSubDomainSummaries,
} from '../home.util';
import { ProductTable } from '../product-table/product-table';

/**
 * The open domain's data products: sub-domain chips (weakest first, each with its score), a search box,
 * and the sortable product table. The filters reset when another domain opens.
 */
@Component({
  selector: 'app-dh-domain-panel',
  imports: [Icon, ProductTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './domain-panel.html',
  styleUrl: './domain-panel.css',
  host: { '(keydown.escape)': 'closed.emit()' },
})
export class DomainPanel {
  private readonly store = inject(DataHubStore);

  readonly summary = input.required<DhDomainSummary>();
  readonly panelId = input.required<string>();
  readonly closed = output<void>();

  protected readonly all = DH_ALL_SUB_DOMAINS;
  protected readonly headingId = computed(() => `${this.panelId()}-title`);
  private readonly domainId = computed(() => this.summary().domain.id);

  protected readonly subDomain = linkedSignal({ source: this.domainId, computation: () => DH_ALL_SUB_DOMAINS });
  protected readonly query = linkedSignal({ source: this.domainId, computation: () => '' });

  protected readonly subDomains = computed(() =>
    dhSubDomainSummaries(this.summary().products).map((s) => ({
      ...s,
      scoreText: dhFormatScore(s.rollup?.score ?? null),
      band: dhBandInfo(s.rollup?.score ?? null),
    })),
  );

  private readonly allRows = computed(() => this.summary().products.map((p) => dhProductRow(p, (x) => this.store.tablesOf(x))));
  protected readonly rows = computed(() => dhFilterRows(this.allRows(), { subDomain: this.subDomain(), query: this.query() }));

  protected readonly countText = computed(() => {
    const shown = this.rows().length;
    const total = this.allRows().length;
    const noun = total === 1 ? 'data product' : 'data products';
    return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
  });

  protected readonly caption = computed(() => {
    const sub = this.subDomain();
    return `${this.summary().domain.name}${sub ? ` · ${sub}` : ''} data products`;
  });

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected clearFilters(): void {
    this.subDomain.set(DH_ALL_SUB_DOMAINS);
    this.query.set('');
  }
}
