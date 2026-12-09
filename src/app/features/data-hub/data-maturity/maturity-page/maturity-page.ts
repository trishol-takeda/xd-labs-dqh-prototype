import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { StatePanel } from '../../../../ui/state-panel/state-panel';
import { DataHubStore } from '../../core/data-hub-store.service';
import { DhMaturityLevel } from '../../core/data-hub.model';
import { MaturityHeatmap } from '../maturity-heatmap/maturity-heatmap';
import { MaturityLegend } from '../maturity-legend/maturity-legend';
import { MaturitySummary } from '../maturity-summary/maturity-summary';
import { MATURITY_INTRO, MATURITY_LEVELS } from '../maturity.constants';
import {
  MaturityFilters,
  NO_MATURITY_FILTERS,
  buildMaturityTree,
  filterMaturityTree,
  filtersActive,
  summariseMaturity,
  toggleId,
} from '../maturity.util';

/**
 * Data Maturity: a summary of where the estate stands, then a heatmap of every assessed data product
 * by capability, grouped under expandable domain rows, with filters, a legend and a full-width view.
 */
@Component({
  selector: 'app-dh-maturity-page',
  imports: [Icon, StatePanel, MaturityHeatmap, MaturityLegend, MaturitySummary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maturity-page.html',
  styleUrl: './maturity-page.css',
})
export class MaturityPage {
  protected readonly store = inject(DataHubStore);
  protected readonly intro = MATURITY_INTRO;
  protected readonly levels = MATURITY_LEVELS;

  protected readonly filters = signal<MaturityFilters>(NO_MATURITY_FILTERS);
  /** Domains open on the page; the page starts collapsed. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set<string>());
  /** Domains open in the full view, kept apart so the page's own state survives it. */
  protected readonly fullExpanded = signal<ReadonlySet<string>>(new Set<string>());

  private readonly fullView = viewChild<ElementRef<HTMLDialogElement>>('fullView');

  protected readonly capabilities = computed(() => this.store.maturityCapabilities());
  protected readonly tree = computed(() =>
    buildMaturityTree(this.store.maturity(), this.store.products(), this.store.domains(), this.capabilities()),
  );
  protected readonly summary = computed(() => summariseMaturity(this.tree(), this.capabilities()));
  protected readonly visible = computed(() => filterMaturityTree(this.tree(), this.filters(), this.capabilities()));
  protected readonly filtering = computed(() => filtersActive(this.filters()));
  protected readonly shownProducts = computed(() => this.visible().reduce((n, d) => n + d.products.length, 0));
  protected readonly allExpanded = computed(() => this.visible().every((d) => this.expanded().has(d.domainId)));
  protected readonly noneExpanded = computed(() => this.visible().every((d) => !this.expanded().has(d.domainId)));

  protected setSearch(search: string): void {
    this.patch({ search });
  }

  protected setDomain(domainId: string): void {
    this.patch({ domainId });
  }

  protected setLevel(value: string): void {
    const n = Number(value);
    this.patch({ level: n >= 1 && n <= 5 ? (n as DhMaturityLevel) : null });
  }

  protected toggleGaps(): void {
    this.patch({ gapsOnly: !this.filters().gapsOnly });
  }

  protected clear(): void {
    this.filters.set(NO_MATURITY_FILTERS);
    this.expanded.set(new Set<string>());
  }

  protected toggle(domainId: string): void {
    this.expanded.update((s) => toggleId(s, domainId));
  }

  protected toggleInFullView(domainId: string): void {
    this.fullExpanded.update((s) => toggleId(s, domainId));
  }

  protected expandAll(): void {
    this.expanded.set(new Set(this.visible().map((d) => d.domainId)));
  }

  protected collapseAll(): void {
    this.expanded.set(new Set<string>());
  }

  /** Opens every domain in the full view; the native dialog returns focus to the trigger on close. */
  protected openFullView(): void {
    this.fullExpanded.set(new Set(this.visible().map((d) => d.domainId)));
    this.fullView()?.nativeElement.showModal();
  }

  protected closeFullView(): void {
    this.fullView()?.nativeElement.close();
  }

  /** Product-level filters open every matching domain, so the matches are on screen. */
  private patch(change: Partial<MaturityFilters>): void {
    this.filters.update((f) => ({ ...f, ...change }));
    const f = this.filters();
    if (f.search.trim() || f.level !== null || f.gapsOnly) this.expandAll();
  }
}
