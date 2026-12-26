// What a rule says of a page, one fault at a time.
import type { Place } from '../tools.ts';

/** The ten, in the order of how much each stands in a person's way. */
export const RULES = ['keyboard', 'name', 'sideways', 'menu', 'target', 'contrast', 'option', 'pill', 'circle', 'edge'] as const;
export type RuleName = (typeof RULES)[number];

export type Fault = {
  rule: RuleName;
  /** Two of one kind have one cause, and are one line. */
  kind: string;
  at: Place;
  /** What is wrong, and by how much. */
  says: string;
  /** What it was held to. */
  needs: string;
  /** What mends it, in a few words. */
  todo: string;
  /** How far off it is, from 0 to 1 and beyond: which of its kind is shown, and which kind of a rule comes first. */
  off: number;
};

/** A measure as it is read: whole, or to a tenth. */
export const px = (n: number): string => String(Math.round(n * 10) / 10);
