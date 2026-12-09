import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { formatDate } from '../../../../core/util/format';
import { OriginTag } from '../../../../ui/origin-tag/origin-tag';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DataHubStore } from '../../core/data-hub-store.service';
import { DataHubUi } from '../../core/data-hub-ui.service';
import { DomainCard } from '../domain-card/domain-card';
import { DomainPanel } from '../domain-panel/domain-panel';
import { EstateBand } from '../estate-band/estate-band';
import { DhDomainSummary, dhDomainSummaries, dhFormatScore, dhPoolSummary } from '../home.util';
import { ScoreHelp } from '../score-help/score-help';

/** Query parameter that names the open domain, so a selected domain can be deep-linked. */
export const DH_HOME_DOMAIN_PARAM = 'domain';
const PANEL_ID = 'dh-domain-panel';

/**
 * Data Hub Home: the estate at a glance. It answers, in order, how the estate is doing and which
 * domain needs a look. Choosing a domain card opens its data products below the cards.
 */
@Component({
  selector: 'app-dh-home-page',
  imports: [DomainCard, DomainPanel, EstateBand, OriginTag, ScoreHelp, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  protected readonly store = inject(DataHubStore);
  private readonly ui = inject(DataHubUi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);

  protected readonly panelId = PANEL_ID;
  private readonly tablesOf = (p: Parameters<DataHubStore['tablesOf']>[0]) => this.store.tablesOf(p);

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  protected readonly hasProducts = computed(() => this.store.products().length > 0);
  protected readonly lastRun = computed(() => {
    const at = this.store.lastRunAt();
    return at ? formatDate(at, true) : null;
  });

  protected readonly estate = computed(() => dhPoolSummary(this.store.products(), this.tablesOf));
  protected readonly domainNames = computed(() => new Map(this.store.domains().map((d) => [d.id, d.name])));
  protected readonly domains = computed(() => dhDomainSummaries(this.store.domains(), this.store.products(), this.tablesOf));

  /** The domain named in the address, when it exists and has products; otherwise nothing is open. */
  protected readonly openDomain = computed<DhDomainSummary | null>(() => {
    const id = this.params().get(DH_HOME_DOMAIN_PARAM);
    return this.domains().find((d) => d.domain.id === id && d.products.length > 0) ?? null;
  });

  protected toggle(id: string): void {
    this.setOpen(this.openDomain()?.domain.id === id ? null : id);
  }

  protected close(): void {
    const id = this.openDomain()?.domain.id;
    this.setOpen(null);
    // The card's toggle stays on the page, so focus goes back to it rather than to <body>.
    if (id) this.document.getElementById(`dh-domain-${id}-toggle`)?.focus();
  }

  protected ask(summary: DhDomainSummary): void {
    const low = summary.lowestProduct;
    this.ui.openAssistant(
      low
        ? `Why is ${low.product.name} the lowest-scoring data product in ${summary.domain.name}, at ${dhFormatScore(low.score)}?`
        : `How is ${summary.domain.name} doing?`,
    );
  }

  private setOpen(id: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [DH_HOME_DOMAIN_PARAM]: id },
      queryParamsHandling: 'merge',
      // Choosing a card is a view change inside the tab, not a place to come back to with Back.
      replaceUrl: true,
    });
  }
}
