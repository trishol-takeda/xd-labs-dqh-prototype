import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { formatDate } from '../../../../../core/util/format';
import { Badge } from '../../../../../ui/badge/badge';
import { DhPipelineRun } from '../../../core/data-hub.model';
import { RUN_STATUS_INFO, formatMinutes } from '../monitoring.util';

/** The recent runs of one pipeline, newest first, as a small captioned table. */
@Component({
  selector: 'app-dh-run-history',
  imports: [Badge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './run-history.html',
})
export class RunHistory {
  readonly runs = input.required<readonly DhPipelineRun[]>();
  readonly caption = input.required<string>();

  protected readonly info = RUN_STATUS_INFO;
  protected readonly date = (iso: string) => formatDate(iso, true);
  protected readonly minutes = formatMinutes;
}
