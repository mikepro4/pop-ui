// What a rule says of a page, one fault at a time.
import type { Place } from '../tools.ts';

/** The eleven, in the order of how much each stands in a person's way; but first the one that others come of. */
export const RULES = ['styles', 'keyboard', 'name', 'sideways', 'contrast', 'target', 'menu', 'option', 'pill', 'circle', 'edge'] as const;
export type RuleName = (typeof RULES)[number];

export type Fault = {
  rule: RuleName;
  /** Two of one kind have one cause, and are one line. */
  kind: string;
  at: Place;
  /** What is wrong, and by how much. */
  says: string;
  /** What it was held to, as it reads after “needs”; null where what is wrong says it already. */
  needs: string | null;
  /** What mends it, in a few words. */
  todo: string;
  /** How far off it is, from 0 to 1 and beyond: which of its kind is shown, and which kind of a rule comes first. */
  off: number;
  /** Met by the keyboard, or in what a press or a right click opened: neither is done in every view. */
  met?: 'by keyboard' | 'in a menu';
};

/** A measure as it is read: whole, or to a tenth. */
export const px = (n: number): string => String(Math.round(n * 10) / 10);
