import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../ui/icon/icon';
import { DhAssistantAnswer } from '../core/assistant.model';
import { bandTone, pct } from '../core/assistant.util';

/** One answer card: text, score bars, lists, links to the screens behind the figures, sources and follow-up questions. */
@Component({
  selector: 'app-dh-assistant-answer',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assistant-answer.html',
  styleUrl: './assistant-answer.css',
})
export class AssistantAnswer {
  readonly answer = input.required<DhAssistantAnswer>();
  /** A follow-up question was picked. */
  readonly question = output<string>();

  protected readonly pct = pct;
  protected readonly bandTone = bandTone;

  protected barWidth(score: number | null): string {
    return `${Math.max(0, Math.min(100, score ?? 0))}%`;
  }
}
