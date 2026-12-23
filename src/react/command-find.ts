// What a palette finds for the words typed in it, and in what order: sums, with no page. A row is read once into the texts it is
// found by, and each letter then asks ten thousand of them in one frame.
import { foldWords } from './fold-words.ts';
import { formatKeys } from './key-format.ts';

/** What is asked of a row. The palette's rows have more. */
export type Findable = {
  id: string;
  label: string;
  where?: string | undefined;
  keys?: string | undefined;
  otherKeys?: string | undefined;
  words?: string | undefined;
  disabled?: boolean | string | undefined;
};

/** The ways a row answers, the best first; 0 is none. */
export const STARTS = 5;
export const WORD = 4;
export const INSIDE = 3;
export const INITIALS = 2;
export const WORDS = 1;

/** A row's texts, folded. Its initials are read when they are first asked for: most letters find a row without them. */
type Read = { label: string; words: string; keys: readonly string[]; initials?: string };
const reads = new WeakMap<Findable, Read>();
const PARTS = /[\p{L}\p{N}]+/gu;
const IS_PART = /[\p{L}\p{N}]/u;

/** Words as they are compared: no case, no accents, one space between. */
const asked = (typed: string): string => foldWords(typed).trim().split(/\s+/).join(' ');
/** A key as it is compared, whatever is written between its tiles: "⌘ D" and "ctrl+d". */
const pressed = (keys: string): string => keys.replace(/\s/g, '').replace(/([^+])\+(?=.)/g, '$1');

/** A key as a Mac writes it, and as the others do; none for a key of one letter, which is no more than a letter. */
const written = new Map<string, readonly string[]>();
function keysOf({ keys, otherKeys }: Findable): readonly string[] {
  const by = `${keys}|${otherKeys}`;
  let all = written.get(by);
  if (!all) {
    all = keys ? [keys, formatKeys(keys, 'windows', otherKeys).join('')].map((one) => pressed(one).toLowerCase()).filter((one) => one.length > 1) : [];
    written.set(by, all);
  }
  return all;
}

function readOf(item: Findable): Read {
  let read = reads.get(item);
  if (!read) {
    read = { label: foldWords(item.label), words: foldWords(`${item.words ?? ''} ${item.where ?? ''}`), keys: keysOf(item) };
    reads.set(item, read);
  }
  return read;
}

const initialsOf = (read: Read): string => (read.initials ??= (read.label.match(PARTS) ?? []).map((word) => [...word][0]).join(''));

/** Where a text has the words: at its start, at a word's, or inside one. */
function placeIn(text: string, words: string): number {
  let best = 0;
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + 1)) {
    if (at === 0) return STARTS;
    if (!IS_PART.test(text[at - 1]!)) return WORD;
    best = INSIDE;
  }
  return best;
}

function scoreOf(item: Findable, words: string, key: string): number {
  const read = readOf(item);
  const { label, words: more, keys } = read;
  const whole = placeIn(label, words);
  if (whole > INSIDE) return whole;
  if (keys.includes(key)) return WORD;
  if (whole) return whole;
  if (words.length > 1 && initialsOf(read).startsWith(words)) return INITIALS;
  if (more.includes(words)) return WORDS;
  const each = words.split(' ');
  // Words in another order, or some in the label and some beside it: as good as the worst of them.
  return each.length > 1 ? Math.min(...each.map((word) => placeIn(label, word) || (more.includes(word) ? WORDS : 0))) : 0;
}

/** How well a row answers the words: its label's start, a word's start (or its very key), inside, its initials, then its words
 *  and numbers and where it lives. 0 is no match. */
export function scorePaletteItem(item: Findable, words: string): number {
  const said = asked(words);
  return said ? scoreOf(item, said, pressed(said)) : 0;
}

type Found<T> = { item: T; score: number; late: number };

/** The best `most` of the rows that answer, the best first. */
function rank<T extends Findable>(items: readonly T[], words: string, recent: readonly string[], most: number): Found<T>[] {
  const late = new Map(recent.map((id, i) => [id, i]));
  const key = pressed(words);
  // What is before what: the off ones last, then by how well they answer, the newest run, the shorter label. Of two that are
  // alike the one given first stays first.
  const before = (a: Found<T>, b: Found<T>): boolean => {
    const off = Number(Boolean(a.item.disabled)) - Number(Boolean(b.item.disabled));
    return (off || b.score - a.score || (a.late === b.late ? 0 : a.late - b.late) || (words ? a.item.label.length - b.item.label.length : 0)) < 0;
  };
  // Kept in order as they are found, and no more of them than are shown: of ten thousand nothing is sorted.
  const found: Found<T>[] = [];
  for (const item of items) {
    const score = words ? scoreOf(item, words, key) : STARTS;
    if (!score) continue;
    const one = { item, score, late: words ? (late.get(item.id) ?? Infinity) : 0 };
    let at = found.length;
    while (at > 0 && before(one, found[at - 1]!)) at -= 1;
    if (at < most) found.splice(at, 0, one);
    if (found.length > most) found.pop();
  }
  return found;
}

/** The rows that answer, the best first: within a score those run lately, the newest before the rest, then the shorter label, then
 *  as they were given. Those that are off come after the others. With nothing typed, as they were given, the off ones last. */
export const rankRows = <T extends Findable>(items: readonly T[], typed: string, recent: readonly string[] = [], most = Infinity): readonly T[] => rank(items, asked(typed), recent, most).map(({ item }) => item);

/** The runs of a label that the words typed are, to be marked: [from, to) in the label as it is written. */
export function marksIn(label: string, typed: string): readonly (readonly [from: number, to: number])[] {
  const words = asked(typed);
  if (!words) return [];
  // Folded letter by letter, so that a place in the folded text is a place in the written one.
  const from: number[] = [];
  let text = '';
  let at = 0;
  for (const letter of label) {
    const folded = foldWords(letter);
    text += folded;
    for (let i = 0; i < folded.length; i += 1) from.push(at);
    at += letter.length;
  }
  from.push(label.length);
  const run = (word: string, place: number): readonly [number, number] => [from[place]!, from[place + word.length]!];
  /** The best of its places: at the start, at a word's, or the first inside one. */
  const first = (word: string): number => {
    let inside = -1;
    for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
      if (i === 0 || !IS_PART.test(text[i - 1]!)) return i;
      if (inside === -1) inside = i;
    }
    return inside;
  };
  const whole = first(words);
  if (whole !== -1) return [run(words, whole)];
  if (words.length > 1) {
    const starts = [...text.matchAll(PARTS)].map((match) => match.index);
    if (starts.map((i) => [...text.slice(i)][0]).join('').startsWith(words)) return starts.slice(0, [...words].length).map((i) => run([...text.slice(i)][0]!, i));
  }
  const runs = words.split(' ').flatMap((word) => {
    const place = first(word);
    return place === -1 ? [] : [run(word, place)];
  });
  return runs
    .sort((a, b) => a[0] - b[0])
    .reduce<(readonly [number, number])[]>((all, next) => {
      const last = all.at(-1);
      if (last && next[0] <= last[1]) all[all.length - 1] = [last[0], Math.max(last[1], next[1])];
      else all.push(next);
      return all;
    }, []);
}

/** What stands under a title: the commands, or what a source has said of the words. */
export type Part<T> = {
  id: string;
  title: string;
  /** The most of its rows while it is not alone. */
  most: number;
  /** null while they are still coming. */
  rows: readonly T[] | null;
  /** While they are: what it said of the words before these. What of it answers these too stands meanwhile. */
  before?: readonly T[] | null | undefined;
  /** They stand in the order they come in. */
  ranked?: boolean | undefined;
  /** It could not be searched. */
  failed?: boolean | undefined;
  /** Its place among the others: 0, it answered as it was asked; of those that answer later, which did so first; Infinity, one that
   *  has not yet. */
  came: number;
  /** What was run lately stands in place of it. */
  commands?: boolean | undefined;
};
export type Standing<T> = { id: string; title: string; rows: readonly T[]; coming: boolean; failed: boolean };

/** The least a section shows once it is alone, and the most of what was run lately. */
const ALONE = 12;
const LATELY = 6;
/** The section of what was run lately, by an id that no source has. */
export const RECENT = ':recent';

/**
 * The sections as they stand, the empty ones left out. With words typed, the one that has the best row is first, so that the first
 * row is the best answer there is. With none, what was run lately stands in place of the commands.
 *
 * What comes late stands under what was there, in the order it came, and what is still coming under that: nothing that is there
 * already is moved. Asked anew, a section keeps its place, and in it what it said before, as far as that answers the new words too:
 * a source that takes a moment does not blink at each letter.
 */
export function standSections<T extends Findable>(parts: readonly Part<T>[], { typed, within, recent, title }: { typed: string; within: string | null; recent: readonly string[]; title: string }): readonly Standing<T>[] {
  const words = asked(typed);
  let given = parts.filter(({ id }) => within === null || id === within);
  const lately: T[] = [];
  if (!words && within === null && recent.length) {
    const at = new Map<string, T>();
    for (const { rows, came } of given) if (!came) for (const row of rows ?? []) if (recent.includes(row.id) && !at.has(row.id)) at.set(row.id, row);
    const rows = recent.flatMap((id) => at.get(id) ?? []);
    lately.push(...rankRows(rows, '', [], LATELY));
    if (lately.length) given = given.filter(({ commands }) => !commands).map((part) => ({ ...part, rows: part.rows?.filter((row) => !at.has(row.id)) ?? null }));
  }
  const standing = given.map((part, at) => {
    const { rows, before, ranked } = part;
    const most = within === null ? part.most : Math.max(ALONE, part.most);
    const answers = (row: T): number => scoreOf(row, words, pressed(words));
    const all = rows ?? (words ? (before ?? []) : []);
    const shown = ranked ? (rows ? all : all.filter(answers)).slice(0, most) : rank(all, words, recent, most).map(({ item }) => item);
    const best = words ? Math.max(0, ...shown.map((row) => (row.disabled ? 0 : answers(row)))) : 0;
    return { id: part.id, title: part.title, rows: shown, coming: rows === null && !part.failed, failed: Boolean(part.failed), came: part.came, best, at };
  });
  // (Of two that are both still coming the first is no number, and the rest decides.)
  standing.sort((a, b) => a.came - b.came || b.best - a.best || a.at - b.at);
  return [...(lately.length ? [{ id: RECENT, title, rows: lately, coming: false, failed: false }] : []), ...standing.filter((one) => one.rows.length || one.coming || one.failed)];
}
