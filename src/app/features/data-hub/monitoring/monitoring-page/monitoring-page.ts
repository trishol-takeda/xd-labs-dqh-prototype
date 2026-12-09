import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

interface SubTab {
  readonly route: string;
  readonly label: string;
}

/** Monitoring: a heading, a sub-navigation between the two monitors, and the active monitor. */
@Component({
  selector: 'app-dh-monitoring-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './monitoring-page.html',
  styleUrl: './monitoring-page.css',
})
export class MonitoringPage {
  protected readonly tabs: readonly SubTab[] = [
    { route: '/hub/monitoring/pipelines', label: 'Pipeline Monitor' },
    { route: '/hub/monitoring/tables', label: 'Data Table Monitor' },
  ];
}
