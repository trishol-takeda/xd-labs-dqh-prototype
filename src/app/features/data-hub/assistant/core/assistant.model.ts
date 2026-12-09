import { DhBand } from '../../core/data-hub.model';

/** A run of answer text, optionally bold (a figure or a name the answer hinges on). */
export interface DhAssistantSegment {
  readonly text: string;
  readonly strong?: boolean;
}

/** A link to a Data Hub screen, e.g. `/hub/data-products/<id>`. */
export interface DhAssistantLink {
  readonly label: string;
  readonly route: string;
}

/** A row of a scores block: a name and its 0–100 score. */
export interface DhAssistantScoreRow {
  readonly label: string;
  readonly score: number | null;
  readonly note?: string;
  readonly route?: string;
}

/** A row of a list block: a name, a plain-language detail and a tone that is never the only signal. */
export interface DhAssistantListRow {
  readonly label: string;
  readonly detail: string;
  readonly tone?: 'danger' | 'warning' | 'success' | 'neutral';
  readonly route?: string;
}

/** The pieces an answer is drawn from, top to bottom. */
export type DhAssistantBlock =
  | { readonly type: 'text'; readonly segments: readonly DhAssistantSegment[] }
  | { readonly type: 'scores'; readonly title: string; readonly rows: readonly DhAssistantScoreRow[] }
  | { readonly type: 'list'; readonly title: string; readonly rows: readonly DhAssistantListRow[] }
  | { readonly type: 'links'; readonly links: readonly DhAssistantLink[] }
  | { readonly type: 'suggestions'; readonly questions: readonly string[] };

export type DhAssistantIntent =
  | 'help'
  | 'not-ready'
  | 'no-data'
  | 'pipelines'
  | 'stale-tables'
  | 'maturity'
  | 'failing-rules'
  | 'lowest-products'
  | 'highest-products'
  | 'estate'
  | 'product'
  | 'domain'
  | 'fallback';

export interface DhAssistantAnswer {
  readonly intent: DhAssistantIntent;
  readonly blocks: readonly DhAssistantBlock[];
  /** Where the figures came from, shown under the answer. */
  readonly sources: readonly string[];
  /** One plain sentence for the screen-reader announcement. */
  readonly summary: string;
}

export type DhAssistantMessage =
  | { readonly id: number; readonly role: 'user'; readonly text: string }
  | { readonly id: number; readonly role: 'assistant'; readonly status: 'pending'; readonly workingLabel: string }
  | { readonly id: number; readonly role: 'assistant'; readonly status: 'answered'; readonly answer: DhAssistantAnswer }
  | { readonly id: number; readonly role: 'assistant'; readonly status: 'stopped' };

export type DhAssistantTone = 'danger' | 'warning' | 'success' | 'neutral';

export const DH_BAND_TONE: Readonly<Record<DhBand, DhAssistantTone>> = {
  critical: 'danger',
  warning: 'warning',
  good: 'success',
  unscored: 'neutral',
};
