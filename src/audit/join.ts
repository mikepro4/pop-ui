// The same fault in eight views, on one page or on many, is told once: of the worst place it was seen in, with the others counted.
import type { Place } from './tools.ts';
import { RULES, type Fault, type RuleName } from './rules/rule.ts';
import type { View } from './views.ts';

/** A fault as it was met: on this page, in this view, of those it was looked for in. */
export type Met = Fault & { page: string; view: View; looked: readonly View[] };
/** A place, on its page: what is said of it where it is worst, the views it is wrong in, and where that is in words. */
export type Spot = Pick<Place, 'selector' | 'words' | 'by'> & { page: string; says: string; views: View[]; where: string };
/** One kind of fault: what is said of it is said of the first of its places, the worst. */
export type Kind = { rule: RuleName; says: string; needs: string | null; todo: string; off: number; places: Spot[] };

/** As they are met by one that goes through the pages and their views in turn: several do at once, and one is quicker than another each time. */
export const inOrder = (all: readonly Met[], pages: readonly string[], views: readonly View[]): Met[] =>
  [...all].sort((a, b) => pages.indexOf(a.page) - pages.indexOf(b.page) || views.indexOf(a.view) - views.indexOf(b.view));

const order = (a: Kind, b: Kind): number => RULES.indexOf(a.rule) - RULES.indexOf(b.rule) || b.off - a.off || b.places.length - a.places.length;

/** The kinds, the worst first: by rule, in the order of how much each stands in a person's way, then by how far off each is. */
export function join(all: readonly Met[]): Kind[] {
  const kinds = new Map<string, Kind & { spots: Map<string, Spot & { off: number; looked: Set<View> }> }>();
  for (const { rule, kind, at, says, needs, todo, off, page, view, looked } of all) {
    const name = `${rule} ${kind}`;
    const known = kinds.get(name) ?? { rule, says, needs, todo, off, places: [], spots: new Map() };
    kinds.set(name, known);
    if (off > known.off) Object.assign(known, { says, needs, todo, off });
    const spot = known.spots.get(`${page} ${at.selector}`) ?? { selector: at.selector, words: at.words, ...(at.by ? { by: at.by } : {}), page, says, views: [], where: '', off, looked: new Set() };
    known.spots.set(`${page} ${at.selector}`, spot);
    for (const one of looked) spot.looked.add(one);
    if (!spot.views.includes(view)) spot.views.push(view);
    if (off > spot.off) Object.assign(spot, { says, off });
  }
  return [...kinds.values()]
    .map(({ spots, ...kind }) => ({ ...kind, places: [...spots.values()].sort((a, b) => b.off - a.off).map(({ off: _, looked, ...spot }) => ({ ...spot, where: sayViews(spot.views, [...looked]) })) }))
    .sort(order);
}

/** So many of them, in their order: the worst of every rule before the second of any, and few of each, so that one fault made over
 *  and over hides no other. */
export function chosen(kinds: readonly Kind[], most: number, ofOne: number): Kind[] {
  const rows = RULES.map((rule) => kinds.filter((one) => one.rule === rule));
  const out: Kind[] = [];
  for (let i = 0; i < ofOne; i += 1) for (const row of rows) if (row[i]) out.push(row[i]!);
  return out.slice(0, most).sort(order);
}

const both = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** Where a thing is wrong, in words, where that is not everywhere it was looked for: “at a desk”, “at 360 in the dark”. */
export function sayViews(seen: readonly View[], looked: readonly View[]): string {
  const [sizes, themes] = [new Set(seen.map((one) => one.size)), new Set(seen.map((one) => one.theme))];
  const isAll = (of: 'size' | 'theme', some: ReadonlySet<string>): boolean => looked.every((one) => some.has(one[of]));
  if (looked.some((one) => sizes.has(one.size) && themes.has(one.theme) && !seen.includes(one))) return `in ${seen.length} of ${looked.length} views`;
  const phones = [...new Set(looked.filter((one) => one.finger).map((one) => one.size))];
  const onPhones = phones.length > 1 && phones.every((one) => sizes.has(one));
  const size = isAll('size', sizes) ? '' : both([...(sizes.has('desk') ? ['at a desk'] : []), ...(onPhones ? ['on a phone'] : [...sizes].filter((one) => one !== 'desk').length ? [`at ${both([...sizes].filter((one) => one !== 'desk'))}`] : [])]);
  const theme = isAll('theme', themes) ? '' : themes.has('dark') ? 'in the dark' : 'in light';
  return [size, theme].filter(Boolean).join(' ');
}
