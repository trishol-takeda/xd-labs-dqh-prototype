import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Badge } from '../../../../ui/badge/badge';
import { Icon } from '../../../../ui/icon/icon';
import { bandOf, scoreLabel } from '../data-products.util';

/** A score as the Data Products tab prints it: band icon, coloured number and the band spoken. "Not yet scored" is a neutral badge. */
@Component({
  selector: 'app-dh-score-value',
  imports: [Badge, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-value.html',
  styleUrl: './score-value.css',
})
export class ScoreValue {
  readonly score = input.required<number | null>();
  protected readonly band = computed(() => bandOf(this.score()));
  protected readonly label = computed(() => scoreLabel(this.score()));
}
