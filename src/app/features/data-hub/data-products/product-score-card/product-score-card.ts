import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatDate } from '../../../../core/util/format';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { DhProduct } from '../../core/data-hub.model';
import { RULE_STATUS_INFO, RuleTally, bandOf, scoreLabel } from '../data-products.util';
import { DeltaValue } from '../delta-value/delta-value';

/** The overall score of a product: score and change, its band, the rule tallies, trustee and last run. */
@Component({
  selector: 'app-dh-product-score-card',
  imports: [Badge, Icon, DeltaValue],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-score-card.html',
  styleUrl: './product-score-card.css',
})
export class ProductScoreCard {
  readonly product = input.required<DhProduct>();
  readonly tally = input.required<RuleTally>();

  protected readonly statusInfo = RULE_STATUS_INFO;
  protected readonly band = computed(() => bandOf(this.product().score));
  protected readonly score = computed(() => scoreLabel(this.product().score));
  protected readonly lastRun = computed(() => {
    const at = this.product().lastRunAt;
    return at ? formatDate(at, true) : null;
  });
}
