import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { compact } from '../../../../../core/util/format';
import { VolumeAnomaly } from '../monitoring.util';

const W = 120;
const PAD = 3;

/** Row counts of recent loads as a small line; the latest load is marked, and turns to the danger tone on an anomaly. */
@Component({
  selector: 'app-dh-volume-trend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './volume-trend.html',
  host: { style: 'display: inline-block;' },
})
export class VolumeTrend {
  readonly history = input.required<readonly number[]>();
  readonly anomaly = input<VolumeAnomaly>(null);
  /** Pixel height; the width scales with it. */
  readonly height = input(28);
  readonly width = input(W);

  protected readonly coords = computed(() => {
    const h = this.history();
    const width = this.width();
    const height = this.height();
    const max = Math.max(1, ...h);
    const min = Math.min(...h, max);
    const span = max - min || 1;
    const step = h.length > 1 ? (width - 2 * PAD) / (h.length - 1) : 0;
    return h.map((v, i) => ({ x: PAD + i * step, y: height - PAD - ((v - min) / span) * (height - 2 * PAD) }));
  });
  protected readonly points = computed(() => this.coords().map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' '));
  protected readonly last = computed(() => this.coords().at(-1) ?? null);
  protected readonly label = computed(() => {
    const h = this.history();
    if (!h.length) return 'No loads recorded';
    const tail = this.anomaly() === 'drop' ? ', latest load is an unusual drop' : this.anomaly() === 'spike' ? ', latest load is an unusual spike' : '';
    return `Rows over the last ${h.length} loads: ${compact(h[0])} to ${compact(h.at(-1) ?? 0)}${tail}`;
  });
}
