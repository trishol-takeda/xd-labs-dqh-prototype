import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { DimensionSummary, bandOf, dimensionSummaryLabel, scoreLabel } from '../data-products.util';

/** One quality dimension of a product: its score, a bar, and the rules behind it. */
@Component({
  selector: 'app-dh-dimension-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dimension-card.html',
  styleUrl: './dimension-card.css',
})
export class DimensionCard {
  readonly summary = input.required<DimensionSummary>();

  protected readonly band = computed(() => bandOf(this.summary().score));
  protected readonly score = computed(() => scoreLabel(this.summary().score, 'No score'));
  protected readonly width = computed(() => `${Math.max(0, Math.min(100, this.summary().score ?? 0))}%`);
  protected readonly detail = computed(() => dimensionSummaryLabel(this.summary().tally));
}
