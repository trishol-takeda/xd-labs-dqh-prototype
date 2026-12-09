import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../ui/icon/icon';
import { MaturityCell, MaturityDomainRow, MaturityProductRow, maturityCell } from '../maturity.util';

interface ProductView {
  readonly row: MaturityProductRow;
  readonly cells: readonly MaturityCell[];
  readonly overall: MaturityCell;
}

interface DomainView {
  readonly row: MaturityDomainRow;
  readonly expanded: boolean;
  readonly countLabel: string;
  readonly cells: readonly MaturityCell[];
  readonly overall: MaturityCell;
  readonly products: readonly ProductView[];
}

/**
 * The maturity heatmap as a real table: capabilities across, domains down, each domain a
 * disclosure row whose products follow it when expanded. Every cell prints its level and is tinted
 * by it, so colour is never the only signal; domain cells are averages and are marked as such.
 */
@Component({
  selector: 'app-dh-maturity-heatmap',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maturity-heatmap.html',
  styleUrl: './maturity-heatmap.css',
})
export class MaturityHeatmap {
  readonly tree = input.required<readonly MaturityDomainRow[]>();
  readonly capabilities = input.required<readonly string[]>();
  /** Ids of the domains whose products are shown. */
  readonly expanded = input<ReadonlySet<string>>(new Set<string>());
  readonly caption = input('Data maturity by domain and data product');
  /** Keeps ids unique when a second copy is on screen (the full view). */
  readonly idPrefix = input('dh-maturity');

  readonly toggled = output<string>();

  protected readonly view = computed<DomainView[]>(() => {
    const caps = this.capabilities();
    const open = this.expanded();
    return this.tree().map((row) => {
      const expanded = open.has(row.domainId);
      const n = row.products.length;
      return {
        row,
        expanded,
        countLabel: `${n} product${n === 1 ? '' : 's'}`,
        cells: caps.map((c) => maturityCell(row.averages[c], true)),
        overall: maturityCell(row.overall, true),
        products: expanded
          ? row.products.map((p) => ({ row: p, cells: caps.map((c) => maturityCell(p.levels[c])), overall: maturityCell(p.overall, true) }))
          : [],
      };
    });
  });
}
