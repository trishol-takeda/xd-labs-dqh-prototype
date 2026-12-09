import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { dhDeltaDirection, dhFormatDelta, dhSpokenDelta } from '../home.util';

const ICONS = { up: 'arrow-up', down: 'arrow-down', flat: 'minus' } as const;
const TONES = { up: 'tone-success', down: 'tone-danger', flat: 'tone-neutral' } as const;

/** A signed change in points with an arrow: the direction is never carried by colour alone. */
@Component({
  selector: 'app-dh-delta',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delta.html',
  styleUrl: './delta.css',
})
export class Delta {
  readonly delta = input.required<number>();
  protected readonly direction = computed(() => dhDeltaDirection(this.delta()));
  protected readonly icon = computed(() => ICONS[this.direction()]);
  protected readonly tone = computed(() => TONES[this.direction()]);
  protected readonly text = computed(() => dhFormatDelta(this.delta()));
  protected readonly spoken = computed(() => dhSpokenDelta(this.delta()));
}
