import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Badge } from '../../../../ui/badge/badge';
import { Delta } from '../delta/delta';
import { ExtremeRow } from '../extreme-row/extreme-row';
import { DhPoolSummary, dhBandInfo, dhFormatScore, dhRuleCountLabel } from '../home.util';

/** The estate's headline: one score with its change and rule count, beside the lowest and highest data product and dimension. */
@Component({
  selector: 'app-dh-estate-band',
  imports: [Badge, Delta, ExtremeRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './estate-band.html',
  styleUrl: './estate-band.css',
})
export class EstateBand {
  readonly summary = input.required<DhPoolSummary>();
  /** Domain names by id, for the note beside a product. */
  readonly domainNames = input<ReadonlyMap<string, string>>(new Map());
  readonly productCount = input(0);

  protected readonly band = computed(() => dhBandInfo(this.summary().rollup?.score ?? null));
  protected readonly scoreText = computed(() => dhFormatScore(this.summary().rollup?.score ?? null));
  protected readonly rules = computed(() => dhRuleCountLabel(this.summary().ruleCount));

  protected domainOf(domainId: string | undefined): string | null {
    return domainId ? (this.domainNames().get(domainId) ?? null) : null;
  }
}
