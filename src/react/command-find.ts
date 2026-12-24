// What a palette finds for the words typed in it, and in what order: sums, with no page. A row is read once into the texts it is
// found by, and each letter then asks ten thousand of them in one frame.
import { foldWords } from './fold-words.ts';
import { formatKeys, SPOKEN_KEYS } from './key-format.ts';
import { NAMED, strokesOf } from './key-names.ts';
import { callsOf, keysTyped } from './key-typed.ts';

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
export const STARTS = 6;
export const WORD = 5;
export const KEY = 4;
export const INSIDE = 3;
export const INITIALS = 2;
export const WORDS = 1;

/** A press, by all that each of its keys is called. */
type Press = readonly (readonly string[])[];
/** A row's texts, folded. Its initials are read when they are first asked for: most letters find a row without them. */
type Read = { label: string; words: string; presses: readonly Press[]; initials?: string };
const reads = new WeakMap<Findable, Read>();
const PARTS = /[\p{L}\p{N}]+/gu;
const IS_PART = /[\p{L}\p{N}]/u;
/** One letter by itself. (Not a figure, nor a sign that is a word of its own: those say enough.) */
const LETTER = /^\p{Ll}$/u;

/** What was typed: its words as they are compared (no case, no accents, one space between), and the keys that they may be. */
type Asked = { words: string; keys: readonly string[] };
function asked(typed: string): Asked {
  const words = foldWords(typed).trim().split(/\s+/).join(' ');
  return { words, keys: keysTyped(words) };
}

/** The presses that a row's keys are, as a Mac has them and as the others do; not one of a letter or a sign alone, which is the key
 *  of too many things to say anything. */
const written = new Map<string, readonly Press[]>();
function pressesOf({ keys = '', otherKeys }: Findable): readonly Press[] {
  const by = `${keys}|${otherKeys}`;
  let all = written.get(by);
  if (!all) {
    all = [keys, formatKeys(keys, 'windows', otherKeys).join(' ')]
      .flatMap(strokesOf)
      .filter(({ held, tile }) => tile && (held.length || tile.length > 1 || NAMED[tile]))
      .map(({ held, tile }) => [...held, tile].map((one) => callsOf(one, SPOKEN_KEYS.mac, SPOKEN_KEYS.windows).map((name) => foldWords(name).replace(/\s/g, ''))));
    written.set(by, all);
  }
  return all;
}
/** Whether the keys typed are a press: each of its keys by one of its names, of a word or two ("page down"), in any order. */
const isPress = (typed: readonly string[], press: Press): boolean =>
  press.length
    ? typed.length >= press.length && [1, 2].some((n) => press.some((names, i) => names.includes(typed.slice(0, n).join('')) && isPress(typed.slice(n), press.filter((_, j) => j !== i))))
    : !typed.length;

function readOf(item: Findable): Read {
  let read = reads.get(item);
  if (!read) {
    read = { label: foldWords(item.label), words: foldWords(`${item.words ?? ''} ${item.where ?? ''}`), presses: pressesOf(item) };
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

function scoreOf(item: Findable, { words, keys }: Asked): number {
  const read = readOf(item);
  const { label, words: more, presses } = read;
  const whole = placeIn(label, words);
  if (whole > KEY) return whole;
  if (presses.some((press) => isPress(keys, press))) return KEY;
  if (whole) return whole;
  // (One letter alone has been found at a word's start by now.)
  if (words.length > 1 && initialsOf(read).startsWith(words)) return INITIALS;
  // And of what stands beside the name it is not asked: half of all that stands there would have it.
  if (!words.includes(' ')) return more.includes(words) && !LETTER.test(words) ? WORDS : 0;
  // Words in another order, or some in the label and some beside it: as good as the worst of them.
  return Math.min(...words.split(' ').map((word) => placeIn(label, word) || (more.includes(word) ? WORDS : 0)));
}

/** How well a row answers the words: its label's start, a word's start, its very key, inside, its initials, then its words and
 *  numbers and where it lives. 0 is no match. */
export function scorePaletteItem(item: Findable, words: string): number {
  const said = asked(words);
  return said.words ? scoreOf(item, said) : 0;
}

type Found<T> = { item: T; score: number; late: number };

/** The best `most` of the rows that answer, the best first. */
function rank<T extends Findable>(items: readonly T[], said: Asked, recent: readonly string[], most: number): Found<T>[] {
  const { words } = said;
  const late = new Map(recent.map((id, i) => [id, i]));
  // What is before what: the off ones last, then by how well they answer, the newest run, the shorter label. Of two that are
  // alike the one given first stays first.
  const before = (a: Found<T>, b: Found<T>): boolean => {
    const off = Number(Boolean(a.item.disabled)) - Number(Boolean(b.item.disabled));
    return (off || b.score - a.score || (a.late === b.late ? 0 : a.late - b.late) || (words ? a.item.label.length - b.item.label.length : 0)) < 0;
  };
  // Kept in order as they are found, and no more of them than are shown: of ten thousand nothing is sorted.
  const found: Found<T>[] = [];
  for (const item of items) {
    const score = words ? scoreOf(item, said) : STARTS;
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

/** What is to be marked in a text as it is written: [from, to). */
export type Run = readonly [from: number, to: number];

/** A text folded letter by letter, so that a place in the folded text is a place in the written one; and the runs in it. */
function lettersOf(written: string) {
  const from: number[] = [];
  let text = '';
  let at = 0;
  for (const letter of written) {
    const folded = foldWords(letter);
    text += folded;
    for (let i = 0; i < folded.length; i += 1) from.push(at);
    at += letter.length;
  }
  from.push(written.length);
  /** To the end of the letter that its last one is in: a syllable is folded into its parts, and what a letter carries is no letter. */
  const run = (word: string, place: number): Run => {
    const end = place + word.length;
    return [from[place]!, from.find((at, i) => i >= end && at > from[end - 1]!)!];
  };
  /** The best of its places: at the start, at a word's, or the first inside one. */
  const first = (word: string): number => {
    let inside = -1;
    for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
      if (i === 0 || !IS_PART.test(text[i - 1]!)) return i;
      if (inside === -1) inside = i;
    }
    return inside;
  };
  /** The words as they stand there together; else each that does, one with the next where they meet. */
  const runsOf = (words: string): readonly Run[] =>
    (first(words) === -1 ? words.split(' ') : [words])
      .flatMap((word) => (first(word) === -1 ? [] : [run(word, first(word))]))
      .sort((a, b) => a[0] - b[0])
      .reduce<Run[]>((all, next) => {
        const last = all.at(-1);
        if (last && next[0] <= last[1]) all[all.length - 1] = [last[0], Math.max(last[1], next[1])];
        else all.push(next);
        return all;
      }, []);
  return { text, run, first, runsOf };
}

/** The runs of a label that the words typed are. */
export function marksIn(label: string, typed: string): readonly Run[] {
  const { words } = asked(typed);
  if (!words) return [];
  const { text, run, first, runsOf } = lettersOf(label);
  if (words.length > 1 && first(words) === -1) {
    const starts = [...text.matchAll(PARTS)].map((match) => match.index);
    if (starts.map((i) => [...text.slice(i)][0]).join('').startsWith(words)) return starts.slice(0, [...words].length).map((i) => run([...text.slice(i)][0]!, i));
  }
  return runsOf(words);
}

/** The runs in where a row lives, if that is why it answers: of the words typed, those that its name does not have. */
export function marksBeside(item: Findable, typed: string): readonly Run[] {
  const said = asked(typed);
  const { words } = said;
  if (!item.where || !words || scoreOf(item, said) !== WORDS) return [];
  const { label } = readOf(item);
  return lettersOf(item.where).runsOf(words.split(' ').filter((word) => !label.includes(word)).join(' '));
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
  before?: { rows: readonly T[]; words: string } | undefined;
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
/** A section as it is drawn, with the places it holds for rows still to come. */
export type Standing<T> = {
  id: string;
  title: string;
  rows: readonly T[];
  coming: number;
  failed: boolean;
  /** It answers later than it is asked. */
  late?: boolean;
  /** The row in hand is its last here: what comes stands under that. */
  open?: boolean;
  /** Its source has answered, and nothing came for the places. */
  over?: boolean;
  /** Every row it had to choose from, shown or not. */
  of?: readonly T[] | undefined;
  /** Its rows with those that have gone since, where one has: the place of each is left empty. */
  slots?: readonly T[] | undefined;
};
/** A section as it stood for the same words. */
export type Stood<T> = Pick<Standing<T>, 'id' | 'rows' | 'of'>;

/** The least a section shows once it is alone, and the most of what was run lately. */
const ALONE = 12;
const LATELY = 6;
/** The places held for the rows of a source that has not answered yet. */
const PLACES = 3;
/** The section of what was run lately, by an id that no source has. */
export const RECENT = ':recent';

/** Where each section stood, for those that keep their place: one that did not is after them all. */
function placesOf(stood: readonly { id: string }[]): (one: { id: string }) => number {
  const at = new Map(stood.map(({ id }, i) => [id, i]));
  return ({ id }) => at.get(id) ?? Infinity;
}

/**
 * A section's rows for words asked before: those that stood, as they stood, whether they are on or off by now, and under them the best
 * of the others in what room there is. Past that come one that the section did not have, where it is among the best there are now, and
 * the best there are where nothing that stood can be done any more: neither waits for other words.
 */
function stayed<T extends Findable>({ rows: were, of = [] }: Stood<T>, rows: readonly T[], said: Asked, best: readonly T[], most: number): readonly T[] {
  const stay = were.flatMap((was) => rows.find(({ id }) => id === was.id) ?? []).filter((row) => !said.words || scoreOf(row, said));
  const none = stay.every((row) => row.disabled);
  let room = most - stay.length;
  return [...stay, ...best.filter((row) => !stay.includes(row) && (room-- > 0 || (none && !row.disabled) || !of.some(({ id }) => id === row.id)))];
}

/**
 * The sections as they stand, the empty ones left out. With words typed, the one that has the best row is first, so that the first
 * row is the best answer there is. With none, what was run lately stands in place of the commands. A section in which nothing can be
 * done, every row of it off, stands after those in which something can. So does a row that is off, in its own
 * section. That is settled as the words are asked: `were` are the sections as they stood for the same ones, and they and their rows
 * stand so still, whatever has come on or gone off since.
 *
 * What comes late stands under what was there, in the order it came, and what is still coming under that: nothing that is there
 * already is moved. Asked anew, a section keeps its place and its height: what it said before stands in it, as far as that answers
 * the new words too, and a place is held for each row that does not. So a source that takes a moment does not blink at each letter;
 * and one that had nothing is not there until it has.
 */
export function standSections<T extends Findable>(parts: readonly Part<T>[], { typed, within, recent, title, were = [] }: { typed: string; within: string | null; recent: readonly string[]; title: string; were?: readonly Stood<T>[] }): readonly Standing<T>[] {
  const now = asked(typed);
  const { words } = now;
  const placeOf = placesOf(were);
  const chosen = (id: string, rows: readonly T[], said: Asked, late: readonly string[], most: number, stood = were.find((one) => one.id === id)): readonly T[] => {
    const best = rank(rows, said, late, most).map(({ item }) => item);
    return stood ? stayed(stood, rows, said, best, most) : best;
  };
  let given = parts.filter(({ id }) => within === null || id === within);
  const lately: T[] = [];
  let ran: readonly T[] = [];
  if (!words && within === null && recent.length) {
    const at = new Map<string, T>();
    for (const { rows, came } of given) if (!came) for (const row of rows ?? []) if (recent.includes(row.id) && !at.has(row.id)) at.set(row.id, row);
    ran = recent.flatMap((id) => at.get(id) ?? []);
    lately.push(...chosen(RECENT, ran, now, [], LATELY));
    if (lately.length) given = given.filter(({ commands }) => !commands).map((part) => ({ ...part, rows: part.rows?.filter((row) => at.get(row.id) !== row) ?? null }));
  }
  /** What of its rows is shown for some words; those that come ranked are known to answer the words that they came for. */
  const shownOf = ({ id, most, ranked }: Part<T>, rows: readonly T[], said: Asked, came: boolean): readonly T[] => {
    const held = within === null ? most : Math.max(ALONE, most);
    if (!ranked) return came ? chosen(id, rows, said, recent, held) : rank(rows, said, recent, held).map(({ item }) => item);
    return (came ? rows : rows.filter((row) => scoreOf(row, said))).slice(0, held);
  };
  const standing = given.map((part, at) => {
    const { id, title, rows, before, came } = part;
    const failed = Boolean(part.failed);
    const waits = rows === null && !failed;
    const shown = rows ? shownOf(part, rows, now, true) : before && words ? shownOf(part, before.rows, now, false) : [];
    const had = !waits ? 0 : before ? shownOf(part, before.rows, asked(before.words), true).length : PLACES;
    const best = words ? Math.max(0, ...shown.map((row) => (row.disabled ? 0 : scoreOf(row, now)))) : 0;
    const off = shown.length > 0 && shown.every((row) => row.disabled);
    return { id, title, rows: shown, of: rows ?? undefined, coming: Math.max(0, had - shown.length), failed, late: came > 0, waits, came, best, off, stood: placeOf(part), at };
  });
  // (Of two that were not there, and of two that are both still coming, the first or the second is no number, and the rest decides.)
  standing.sort((a, b) => a.stood - b.stood || a.came - b.came || b.best - a.best || Number(a.off) - Number(b.off) || a.at - b.at);
  const there = standing.filter((one) => one.rows.length || one.coming || one.failed);
  const next = standing.find((one) => one.waits);
  if (next && !there.length && !lately.length) there.push({ ...next, coming: 1 });
  return [...(lately.length ? [{ id: RECENT, title, rows: lately, of: ran, coming: 0, failed: false }] : []), ...there];
}

/** The sections down to a row in hand: of its own what is over it, and itself. (Of a section with no such row, the whole.) */
export function standTo<T>(sections: readonly Standing<T>[], within: string | undefined, row: T | undefined): readonly Standing<T>[] {
  const at = sections.findIndex(({ id }) => id === within);
  if (at < 0) return sections;
  const own = sections[at]!;
  if (row === undefined) return [...sections.slice(0, at), own];
  const slots = placesIn(own).slice(0, placesIn(own).indexOf(row) + 1);
  return [...sections.slice(0, at), { ...own, rows: slots.filter((one) => own.rows.includes(one)), slots, coming: 0, open: true }];
}

/** What is kept as the hand goes to another row: the sections as they are drawn, down to the furthest row it has been on. */
export function standFar<T extends Findable>(kept: readonly Standing<T>[], sections: readonly Standing<T>[], within: string | undefined, row: T | undefined): readonly Standing<T>[] {
  const far = kept.at(-1);
  const end = sections.findIndex(({ id }) => id === far?.id);
  const at = sections.findIndex(({ id }) => id === within);
  if (!far || at < 0 || at > end) return standTo(sections, within, row);
  if (!far.open) return sections.slice(0, end + 1);
  const slots = placesIn(sections[end]!);
  const last = placesIn(far).at(-1);
  const reach = slots.findIndex(({ id }) => id === last?.id);
  return at < end || (row && reach > slots.indexOf(row)) ? standTo(sections, far.id, slots[reach]) : standTo(sections, within, row);
}

const placesIn = <T>({ rows, slots }: Standing<T>): readonly T[] => slots ?? rows;

/**
 * The sections once a row has been taken by hand, in the section `hand` (none: on the line under them all). `kept` is what stood down
 * to it then (standTo, standFar). While the hand is there nothing over its row changes its height. Of what stood over it a row that
 * has gone leaves its place empty, and one that comes waits until the hand is in its section or over it, or other words are asked. Of
 * a source that answers later what stood there stays, and what it says now goes into the places it held. All else stands under the
 * row: what comes in its own section, and a section that was not there.
 */
export function standOn<T extends Findable>(kept: readonly Standing<T>[], now: readonly Standing<T>[], isThere: (id: string) => boolean, hand: string | undefined = kept.at(-1)?.open ? kept.at(-1)!.id : undefined): readonly Standing<T>[] {
  if (!kept.length) return now;
  const own = kept.findIndex(({ id }) => id === hand);
  const stays = kept.flatMap((was, at): readonly Standing<T>[] => {
    const is = now.find(({ id }) => id === was.id);
    if (!is && !isThere(was.id)) return [];
    const said = is?.rows ?? [];
    if (was.late) {
      if (was.failed) return [was];
      const rows = was.rows.map((row) => said.find(({ id }) => id === row.id) ?? row);
      const more = said.filter((row) => !was.rows.some(({ id }) => id === row.id));
      const coming = is?.coming ?? 0;
      if (was.open) return [{ ...was, rows: [...rows, ...more], slots: undefined, coming, open: false }];
      const came = more.slice(0, was.coming);
      return [{ ...was, rows: [...rows, ...came], coming: was.coming - came.length, over: !coming }];
    }
    const over = own < 0 || at < own;
    if (over ? was.failed : was.failed || is?.failed || at > own) return over ? [was] : is ? [is] : [];
    const there = is?.of ?? said;
    const slots = placesIn(was).map((row) => said.find(({ id }) => id === row.id) ?? there.find(({ id }) => id === row.id) ?? row);
    const rows = slots.filter((row) => said.includes(row) || there.includes(row));
    const more = over ? [] : said.filter((row) => !slots.includes(row));
    return [{ ...(is ?? was), rows: [...rows, ...more], slots: rows.length < slots.length ? [...slots, ...more] : undefined, coming: over ? 0 : (is?.coming ?? 0), failed: false, open: false }];
  });
  return own < 0 ? stays : [...stays, ...now.filter(({ id }) => !kept.some((one) => one.id === id))];
}
