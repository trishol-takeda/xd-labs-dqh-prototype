import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { Delta } from '../delta/delta';
import { ExtremeRow } from '../extreme-row/extreme-row';
import { DhDomainSummary, dhBandInfo, dhFormatScore, dhRuleCountLabel } from '../home.util';
import { ScoreBar } from '../score-bar/score-bar';

/** One domain at a glance. Its toggle opens the domain's data products in the panel below the cards. */
@Component({
  selector: 'app-dh-domain-card',
  imports: [Badge, Delta, ExtremeRow, Icon, ScoreBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './domain-card.html',
  styleUrl: './domain-card.css',
})
export class DomainCard {
  readonly summary = input.required<DhDomainSummary>();
  readonly open = input(false);
  /** The id of the panel the toggle controls. */
  readonly panelId = input.required<string>();
  readonly toggled = output<void>();
  readonly ask = output<void>();

  protected readonly band = computed(() => dhBandInfo(this.summary().rollup?.score ?? null));
  protected readonly scoreText = computed(() => dhFormatScore(this.summary().rollup?.score ?? null));
  protected readonly rules = computed(() => dhRuleCountLabel(this.summary().ruleCount));
  protected readonly headingId = computed(() => `dh-domain-${this.summary().domain.id}-title`);
  protected readonly toggleId = computed(() => `dh-domain-${this.summary().domain.id}-toggle`);
  protected readonly productLabel = computed(() => {
    const n = this.summary().products.length;
    return `${n} data ${n === 1 ? 'product' : 'products'}`;
  });
}
