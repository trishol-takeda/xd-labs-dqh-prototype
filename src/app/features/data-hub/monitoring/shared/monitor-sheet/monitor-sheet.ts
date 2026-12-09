import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { Icon } from '../../../../../ui/icon/icon';

let nextId = 0;

/**
 * A right-hand details sheet built on the native modal <dialog>: labelled by its title, Escape and the
 * backdrop close it, focus moves to the close button on open and returns to the trigger on close.
 * Render it with @if; it opens when created and the parent removes it on (closed).
 */
@Component({
  selector: 'app-dh-monitor-sheet',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './monitor-sheet.html',
  styleUrl: './monitor-sheet.css',
})
export class MonitorSheet {
  readonly heading = input.required<string>();
  /** Short kind line above the title, e.g. "Pipeline". */
  readonly eyebrow = input('');
  readonly closed = output<void>();

  protected readonly titleId = `dh-sheet-title-${++nextId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeBtn');
  private readonly trigger = (globalThis.document?.activeElement as HTMLElement | null) ?? null;

  constructor() {
    afterNextRender(() => {
      const dlg = this.dialog().nativeElement;
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      this.closeButton().nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.trigger?.isConnected) this.trigger.focus();
    });
  }

  /** Escape fires "cancel": keep the dialog in the DOM and let the parent remove it. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }

  /** A click on the dialog element itself (not its content) is a click on the backdrop. */
  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.closed.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
    }
  }
}
