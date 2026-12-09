import { DhMaturityLevel } from '../core/data-hub.model';

/** Tone class suffix a level cell takes; maps onto the token-based backgrounds in styles.css. */
export type MaturityTone = 'danger' | 'warning' | 'neutral' | 'info' | 'success';

export interface MaturityLevelDef {
  readonly level: DhMaturityLevel;
  readonly name: string;
  readonly description: string;
  readonly tone: MaturityTone;
}

/** The five maturity levels, lowest first. Copy is the prototype's own. */
export const MATURITY_LEVELS: readonly MaturityLevelDef[] = [
  { level: 1, name: 'Initial', description: 'Done ad hoc, if at all. Depends on individuals.', tone: 'danger' },
  { level: 2, name: 'Developing', description: 'Some practice in place, but patchy and mostly manual.', tone: 'warning' },
  { level: 3, name: 'Defined', description: 'A documented, repeatable approach that the team follows.', tone: 'neutral' },
  { level: 4, name: 'Managed', description: 'Measured and checked routinely, with owners acting on the results.', tone: 'info' },
  { level: 5, name: 'Optimised', description: 'Automated and continuously improved across the product.', tone: 'success' },
];

export const MATURITY_LEVEL_BY_NUMBER: Readonly<Record<DhMaturityLevel, MaturityLevelDef>> = {
  1: MATURITY_LEVELS[0],
  2: MATURITY_LEVELS[1],
  3: MATURITY_LEVELS[2],
  4: MATURITY_LEVELS[3],
  5: MATURITY_LEVELS[4],
};

/** A capability at or below this level counts as a gap. */
export const MATURITY_GAP_LEVEL: DhMaturityLevel = 2;

export const MATURITY_INTRO =
  'How far each data product has come on the practices that keep data trustworthy, from 1 (Initial) to 5 (Optimised).';

export const MATURITY_AGGREGATE_TEXT =
  'Domain rows show the average of the data products listed under them, to one decimal place. Expand a domain to see the levels behind an average.';
