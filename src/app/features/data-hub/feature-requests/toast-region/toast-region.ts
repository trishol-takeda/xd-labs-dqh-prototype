import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { DhToasts } from '../core/toasts.service';

/**
 * Where toasts show, bottom right. Two live regions are always in the page, so a screen reader hears
 * a toast as it arrives: confirmations politely, failures at once.
 */
@Component({
  selector: 'app-dh-toast-region',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toast-region.html',
  styleUrl: './toast-region.css',
})
export class ToastRegion {
  protected readonly toasts = inject(DhToasts);
  protected readonly successes = computed(() => this.toasts.toasts().filter((t) => t.kind === 'success'));
  protected readonly errors = computed(() => this.toasts.toasts().filter((t) => t.kind === 'error'));
}
