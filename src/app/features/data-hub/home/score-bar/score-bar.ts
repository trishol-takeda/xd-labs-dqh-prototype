import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { dhBandInfo } from '../home.util';

/** A 0–100 bar tinted by score band. Decorative: the score is always printed beside it. */
@Component({
  selector: 'app-dh-score-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-bar.html',
  styleUrl: './score-bar.css',
  host: { 'aria-hidden': 'true' },
})
export class ScoreBar {
  readonly score = input.required<number | null>();
  protected readonly width = computed(() => `${Math.max(0, Math.min(100, this.score() ?? 0))}%`);
  protected readonly tone = computed(() => dhBandInfo(this.score()).tone);
}
