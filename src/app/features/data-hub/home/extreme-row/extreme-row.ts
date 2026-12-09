import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../ui/icon/icon';
import { DH_EMPTY_VALUE, dhBandInfo, dhFormatScore } from '../home.util';

/** One "Lowest" or "Highest" fact: a label with an arrow, a name (linked when it has a page) and its score. */
@Component({
  selector: 'app-dh-extreme-row',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './extreme-row.html',
  styleUrl: './extreme-row.css',
})
export class ExtremeRow {
  readonly kind = input.required<'lowest' | 'highest'>();
  readonly name = input.required<string | null>();
  readonly score = input<number | null>(null);
  readonly note = input<string | null>(null);
  /** Router commands for the name, or null to print it as text. */
  readonly link = input<readonly string[] | null>(null);

  protected readonly empty = DH_EMPTY_VALUE;
  protected readonly label = computed(() => (this.kind() === 'lowest' ? 'Lowest' : 'Highest'));
  protected readonly icon = computed(() => (this.kind() === 'lowest' ? 'arrow-down' : 'arrow-up'));
  protected readonly scoreText = computed(() => dhFormatScore(this.score()));
  protected readonly toneClass = computed(() => `tone-${dhBandInfo(this.score()).tone}`);
}
