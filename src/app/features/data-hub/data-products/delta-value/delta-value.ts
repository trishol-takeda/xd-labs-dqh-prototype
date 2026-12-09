import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { deltaInfo } from '../data-products.util';

/** A signed change in points with an arrow; the direction is spoken, not left to colour. */
@Component({
  selector: 'app-dh-delta-value',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delta-value.html',
  styleUrl: './delta-value.css',
})
export class DeltaValue {
  readonly current = input.required<number | null>();
  readonly previous = input.required<number | null>();
  protected readonly delta = computed(() => deltaInfo(this.current(), this.previous()));
}
