import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MATURITY_AGGREGATE_TEXT, MATURITY_LEVELS } from '../maturity.constants';

/** Key to the heatmap: what each level means, and how averages are marked. */
@Component({
  selector: 'app-dh-maturity-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maturity-legend.html',
  styleUrl: './maturity-legend.css',
})
export class MaturityLegend {
  protected readonly levels = MATURITY_LEVELS;
  protected readonly aggregateText = MATURITY_AGGREGATE_TEXT;
}
