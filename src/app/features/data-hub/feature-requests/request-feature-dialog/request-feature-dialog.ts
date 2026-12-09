import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';
import { DhFeatureRequestsApi, DhFeatureRequestsApiError } from '../core/feature-requests-api';
import { DhFeatureRequest, DhFeatureRequestFieldErrors } from '../core/feature-requests.model';
import { DH_FEATURE_REQUESTS_COPY, validateFeatureRequest } from '../core/feature-requests.util';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * "Request a feature" dialog (native modal <dialog>, as the repo's Modal). Opens with focus on Title and
 * keeps Tab inside. Emits `created` with the new request, or `closed` on Cancel, X or Escape (typed text
 * is discarded; no confirm step). A failed save keeps the dialog open with the text as typed.
 * The page that opens it puts focus back on the button that opened it.
 */
@Component({
  selector: 'app-dh-request-feature-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './request-feature-dialog.html',
  styleUrl: './request-feature-dialog.css',
})
export class RequestFeatureDialog {
  private readonly api = inject(DhFeatureRequestsApi);

  readonly created = output<DhFeatureRequest>();
  readonly closed = output<void>();

  protected readonly copy = DH_FEATURE_REQUESTS_COPY;

  protected readonly title = signal('');
  protected readonly summary = signal('');
  protected readonly errors = signal<DhFeatureRequestFieldErrors>({});
  protected readonly submitError = signal(false);
  protected readonly saving = signal(false);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly titleInput = viewChild.required<ElementRef<HTMLInputElement>>('titleInput');
  private readonly summaryInput = viewChild.required<ElementRef<HTMLTextAreaElement>>('summaryInput');
  private done = false;

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
      this.titleInput().nativeElement.focus();
    });
  }

  protected onInput(field: 'title' | 'summary', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    (field === 'title' ? this.title : this.summary).set(value);
  }

  protected async submit(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.saving()) return;
    const validation = validateFeatureRequest({ title: this.title(), summary: this.summary() });
    this.errors.set(validation.errors);
    this.submitError.set(false);
    if (!validation.valid) {
      this.focusFirstInvalid(validation.errors);
      return;
    }
    this.saving.set(true);
    try {
      const created = await this.api.create(validation.value);
      this.saving.set(false);
      this.finish(() => this.created.emit(created));
    } catch (error: unknown) {
      this.saving.set(false);
      const fieldErrors = error instanceof DhFeatureRequestsApiError && error.status === 400 ? (error.body.fieldErrors ?? null) : null;
      if (fieldErrors === null) {
        this.submitError.set(true);
      } else {
        this.errors.set(fieldErrors);
        this.focusFirstInvalid(fieldErrors);
      }
    }
  }

  protected cancel(): void {
    this.finish(() => this.closed.emit());
  }

  /** Escape: the browser would close the dialog itself; the page decides instead. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    this.cancel();
  }

  /** Keeps Tab and Shift+Tab inside the dialog. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(this.dialog().nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !this.dialog().nativeElement.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusFirstInvalid(errors: DhFeatureRequestFieldErrors): void {
    if (errors.title) this.titleInput().nativeElement.focus();
    else if (errors.summary) this.summaryInput().nativeElement.focus();
  }

  private finish(emit: () => void): void {
    if (this.done) return;
    this.done = true;
    const dialog = this.dialog().nativeElement;
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    emit();
  }
}
