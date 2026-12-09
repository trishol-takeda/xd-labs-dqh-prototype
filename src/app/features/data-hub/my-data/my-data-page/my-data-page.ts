import { ChangeDetectionStrategy, Component } from '@angular/core';
import { StatePanel } from '../../../../ui/state-panel/state-panel';

/** My Data: reserved for the January release; its content follows later. */
@Component({
  selector: 'app-dh-my-data-page',
  imports: [StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="stack-lg" aria-labelledby="dh-my-data-title">
      <h2 id="dh-my-data-title">My Data</h2>
      <section class="card">
        <app-state-panel
          kind="empty"
          title="My Data is coming soon"
          message="This tab will bring together the data products, tables and rules you look after."
        />
      </section>
    </section>
  `,
})
export class MyDataPage {}
