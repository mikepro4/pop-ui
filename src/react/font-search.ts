// The sums of the font picker's list, with no page: which families answer a search and pass the filters, best first;
// the rows they make, with the pinned groups under their headings; and where a key goes from row to row.

/** A family as the list shows it: what choosing it gives, what the row says, and what it has. */
export type FontFamily = {
  /** What choosing it gives, and what its face is asked for by. */
  family: string;
  /** The name shown and searched, when it is not the family's own. */
  label?: string;
  category?: string;
  variable?: boolean;
  /** Its axes, by their tags: "wght", "wdth". */
  axes?: readonly string[];
  italic?: boolean;
  scripts?: readonly string[];
};

/** Families listed first under a heading: the recent ones, your own. */
export type FontGroup = { title: string; families: readonly string[] };

export type FontFilters = { category?: string; variable?: boolean; width?: boolean; italic?: boolean; script?: string };

export type FontRow = { key: string; heading: string } | { key: string; heading?: undefined; font: FontFamily; place: number };

/** The tag of the axis that makes a font wider or narrower. */
const WIDTH = 'wdth';

export const shownName = (font: FontFamily): string => font.label ?? font.family;

/** Words as they are compared: no case, no accents, one space between. */
const plain = (words: string): string => words.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim().split(/\s+/).join(' ');
const names = new WeakMap<FontFamily, string>();
function plainName(font: FontFamily): string {
  let name = names.get(font);
  if (name === undefined) names.set(font, (name = plain(shownName(font))));
  return name;
}

/** The ways a name answers, best first: it is the words; it begins with them; a word of it does; it holds them; it holds
 *  each of them somewhere. */
const ANSWERS: readonly ((name: string, asked: string) => boolean)[] = [
  (name, asked) => name === asked,
  (name, asked) => name.startsWith(asked),
  (name, asked) => name.includes(` ${asked}`),
  (name, asked) => name.includes(asked),
  (name, asked) => asked.split(' ').every((word) => name.includes(word)),
];

const has = (font: FontFamily, filters: FontFilters): boolean =>
  (filters.category === undefined || font.category === filters.category) &&
  (!filters.variable || font.variable === true) &&
  (!filters.width || (font.axes ?? []).includes(WIDTH)) &&
  (!filters.italic || font.italic === true) &&
  (filters.script === undefined || (font.scripts ?? []).includes(filters.script));

/**
 * The families that answer a query and pass the filters, best first: the name itself, a name beginning with the query,
 * a word of it beginning with it, a name holding it, a name holding every word of it. Among equals, the list's own
 * order (the most used first, when it is given so).
 */
export function searchFonts<T extends FontFamily>(families: readonly T[], query: string, filters: FontFilters = {}): T[] {
  const asked = plain(query);
  const left = families.filter((font) => has(font, filters));
  if (!asked) return left;
  const ranks: T[][] = ANSWERS.map(() => []);
  for (const font of left) {
    const name = plainName(font);
    ranks[ANSWERS.findIndex((answers) => answers(name, asked))]?.push(font);
  }
  return ranks.flat();
}

export const isNarrowed = (query: string, filters: FontFilters): boolean => plain(query) !== '' || Object.values(filters).some((asked) => asked !== undefined && asked !== false);

/** The key of a family's row in the whole list (a pinned one has another, for its row in its group). */
export const wholeKey = (family: string): string => `all\n${family}`;

/**
 * The rows: with nothing typed and nothing narrowed, each pinned group that holds something under its heading, then
 * every family under `all` (with no group before it, no heading). Otherwise the families that answer, by themselves.
 */
export function fontRows(families: readonly FontFamily[], query: string, filters: FontFilters, pinned: readonly FontGroup[], all: string): FontRow[] {
  const rows: FontRow[] = [];
  let place = 0;
  const add = (group: string, fonts: readonly FontFamily[]): void => {
    for (const font of fonts) rows.push({ key: group ? `${group}\n${font.family}` : wholeKey(font.family), font, place: (place += 1) });
  };
  if (!isNarrowed(query, filters) && pinned.length) {
    const byName = new Map(families.map((font) => [font.family, font]));
    pinned.forEach((group, i) => {
      const fonts = [...new Set(group.families)].flatMap((family) => byName.get(family) ?? []);
      if (!fonts.length) return;
      rows.push({ key: `heading ${i}`, heading: group.title });
      add(`pinned ${i}`, fonts);
    });
    if (rows.length) rows.push({ key: 'heading all', heading: all });
  }
  add('', searchFonts(families, query, filters));
  return rows;
}

/** The family row `by` rows on from `at` (before the first: −1), past the headings, held at the ends; −1 with none. */
export function nextRow(rows: readonly FontRow[], at: number, by: number): number {
  const way = by < 0 ? -1 : 1;
  const isFont = (i: number): boolean => rows[i] !== undefined && rows[i].heading === undefined;
  const aim = Math.min(rows.length - 1, Math.max(0, at + by));
  for (let i = aim; i >= 0 && i < rows.length; i += way) if (isFont(i)) return i;
  // Only headings that way: the nearest family the other way.
  for (let i = aim; i >= 0 && i < rows.length; i -= way) if (isFont(i)) return i;
  return -1;
}

/** The scripts the families have, the most common first. */
export function scriptsOf(families: readonly FontFamily[]): string[] {
  const count = new Map<string, number>();
  for (const font of families) for (const script of font.scripts ?? []) count.set(script, (count.get(script) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([script]) => script);
}
