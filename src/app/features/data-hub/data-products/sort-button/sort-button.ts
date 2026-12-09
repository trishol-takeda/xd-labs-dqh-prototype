import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';

/**
 * The button inside a sortable column header. The <th> carries aria-sort (see ariaSort in data-products.util);
 * this draws the label and the direction arrow.
 */
@Component({
  selector: 'app-dh-sort-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sort-button.html',
  styleUrl: './sort-button.css',
})
export class SortButton {
  readonly label = input.required<string>();
  /** 'none' when the column is not the sorted one. */
  readonly state = input.required<'ascending' | 'descending' | 'none'>();
  readonly sortRequest = output();
}
