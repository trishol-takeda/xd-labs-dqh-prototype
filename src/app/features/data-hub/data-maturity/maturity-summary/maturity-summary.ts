import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatDate } from '../../../../core/util/format';
import { MATURITY_LEVEL_BY_NUMBER } from '../maturity.constants';
import { MaturitySummary as Summary, formatLevel, levelOf, maturityCell } from '../maturity.util';

/** Headline figures for the Data Maturity tab: coverage, the average level, the strongest and weakest capability, and the spread of products across levels. */
@Component({
  selector: 'app-dh-maturity-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maturity-summary.html',
  styleUrl: './maturity-summary.css',
})
export class MaturitySummary {
  readonly summary = input.required<Summary>();

  protected readonly overall = computed(() => maturityCell(this.summary().overall, true));
  protected readonly lastAssessed = computed(() => {
    const at = this.summary().lastAssessedAt;
    return at ? formatDate(at) : '–';
  });
  protected readonly distribution = computed(() => {
    const s = this.summary();
    const max = Math.max(1, ...s.distribution.map((d) => d.count));
    return s.distribution.map((d) => ({
      ...d,
      name: MATURITY_LEVEL_BY_NUMBER[d.level].name,
      tone: MATURITY_LEVEL_BY_NUMBER[d.level].tone,
      width: `${Math.round((d.count / max) * 100)}%`,
    }));
  });

  protected levelName(value: number | null): string {
    const level = levelOf(value);
    return level ? MATURITY_LEVEL_BY_NUMBER[level].name : '';
  }

  protected format(value: number | null): string {
    return formatLevel(value, true);
  }
}
