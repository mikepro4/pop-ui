// Who is here, as the parts of presence are told it: by the application, which alone knows of a network. A person has a
// lasting id, a name and a colour. A colour that is not given is one of seven, begun at by the id, so that it is mostly the
// same on every screen, and never the same for two people here while there are enough. Who has one keeps it, in every part of
// the page and for as long as the page is open, whoever comes and goes.
import { firstLetter } from './first-letter.ts';

export type Person = {
  /** Lasting, and the same on every screen. */
  id: string;
  name: string;
  /** Any colour of CSS. Give it where every screen has to agree on it. Left out: one of `--pu-person-1` to `-7`. */
  colour?: string;
  /** The address of a picture of them. Left out, or not to be had: the first letters of the name. */
  picture?: string;
  /** Here, and with another page or another thing before them. */
  away?: boolean;
  /** What they are at, in a few words: "In the timeline". */
  doing?: string;
};

/** A place in the picture's units, or the box's pixels. */
export type PersonPlace = { x: number; y: number };

const HUES = 7;

/** Where the walk through the hues begins (FNV-1a): ids that are alike begin far apart. */
function begins(id: string): number {
  let n = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) n = Math.imul(n ^ id.charCodeAt(i), 0x01000193);
  return (n >>> 0) % HUES;
}

/** The hue of everybody this page has met. A server remembers nobody: it draws for many pages. */
const met = new Map<string, number>();

/** The colour of each, by their id, as CSS takes it. */
export function personColours(people: readonly Person[]): ReadonlyMap<string, string> {
  const has: number[] = Array.from({ length: HUES }, () => 0);
  const hues = new Map<string, number>();
  const hold = (id: string, hue: number): void => {
    hues.set(id, hue);
    has[hue]! += 1;
  };
  const without = people.filter((one) => !one.colour);
  // More people than hues share them; until then two that were met apart, with the same, part here.
  const most = Math.ceil(without.length / HUES);
  for (const { id } of without) {
    const hue = met.get(id);
    if (hue !== undefined && !hues.has(id) && has[hue]! < most) hold(id, hue);
  }
  for (const { id } of without) {
    if (hues.has(id)) continue;
    const least = Math.min(...has);
    let hue = begins(id);
    while (has[hue] !== least) hue = (hue + 1) % HUES;
    hold(id, hue);
    if (typeof document !== 'undefined') met.set(id, hue);
  }
  return new Map(people.map(({ id, colour }) => [id, colour || `var(--pu-person-${hues.get(id)! + 1})`]));
}

/** What stands for a name on a disc: the first letters of its first and its last word. One, in a script that has no capitals: there
 *  a second is a word of its own, or joins the first. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}\p{Extended_Pictographic}]+/u, '')).filter(Boolean);
  const first = firstLetter(words[0] ?? '');
  const last = words.length > 1 ? firstLetter(words[words.length - 1]!) : '';
  const cased = (letter: string): boolean => letter.toLowerCase() !== letter.toUpperCase();
  return cased(first) && cased(last) ? (first + last).toUpperCase() : first.toUpperCase();
}
