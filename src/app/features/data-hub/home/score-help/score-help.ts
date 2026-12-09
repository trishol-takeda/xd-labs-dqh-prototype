import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChild } from '@angular/core';
import { Icon } from '../../../../ui/icon/icon';

interface HelpStep {
  readonly title: string;
  readonly text: string;
}

/** "How the score is calculated": a disclosure that explains how a score rolls up from rule to estate. */
@Component({
  selector: 'app-dh-score-help',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-help.html',
  styleUrl: './score-help.css',
  host: { '(keydown.escape)': 'close()' },
})
export class ScoreHelp {
  protected readonly open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly steps: readonly HelpStep[] = [
    { title: 'Rule', text: 'Each rule checks one field and scores the share of records that pass, from 0 to 100.' },
    { title: 'Table', text: 'A table scores the mean of the rules that run on it.' },
    { title: 'Data product', text: 'A data product scores the mean of its scored tables. Its dimension scores are the mean of its rules in each dimension.' },
    { title: 'Domain and estate', text: 'A domain, a sub-domain and the whole estate score the mean of their scored data products.' },
  ];

  protected toggle(): void {
    this.open.update((v) => !v);
  }

  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }
}
