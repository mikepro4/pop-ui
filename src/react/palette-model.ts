// The sums of a palette: its colours in the sections they are drawn in, a place among them (a drop, a step of the keys)
// and what the palette is with a colour moved there, and a name that no colour has. Free of React and of the page.
import type { PaletteColour, PaletteGroup } from './palette-context.ts';

/** Colours under one head. Those in no group come first, with none. */
export type Section = { group: string | undefined; name: string | undefined; colours: readonly PaletteColour[] };
/** Where a colour lands: in a section, before one of its colours, or the last of it. */
export type Place = { group: string | undefined; before: string | undefined };

const groupOf = (colour: PaletteColour): string | undefined => colour.group || undefined;

/**
 * The colours as they are drawn: those in no group, then each of `groups` in its order (one that holds nothing only when
 * `empties`, so that a colour can be put in it), then the groups that only a colour names, by that name.
 */
export function sectionsOf(colours: readonly PaletteColour[], groups: readonly PaletteGroup[] = [], empties = false): Section[] {
  const held = new Map<string | undefined, PaletteColour[]>([undefined, ...groups.map((group) => group.id)].map((id) => [id, []]));
  for (const colour of colours) {
    const own = held.get(groupOf(colour));
    if (own) own.push(colour);
    else held.set(groupOf(colour), [colour]);
  }
  return [...held].flatMap(([group, own]) => {
    const given = groups.find((one) => one.id === group);
    return own.length || (empties && given) ? [{ group, name: given?.name ?? group, colours: own }] : [];
  });
}

/** One place up or down the colours as they are drawn: past the end of its section, into the next. Null at the ends. */
export function placeBeside(sections: readonly Section[], id: string, by: -1 | 1): Place | null {
  const at = sections.findIndex((section) => section.colours.some((colour) => colour.id === id));
  const own = sections[at]?.colours ?? [];
  const to = own.findIndex((colour) => colour.id === id) + by;
  if (own[to]) return { group: sections[at]!.group, before: own[by < 0 ? to : to + 1]?.id };
  const next = sections[at + by];
  return at >= 0 && next ? { group: next.group, before: by < 0 ? undefined : next.colours[0]?.id } : null;
}

/** The palette with one colour at a place, the others in the order they had. Null when it stands there already, and
 *  before one that is not there (itself, for one). */
export function moveColour(colours: readonly PaletteColour[], id: string, to: Place): readonly PaletteColour[] | null {
  const moved = colours.find((colour) => colour.id === id);
  const there = colours.filter((colour) => groupOf(colour) === to.group);
  const now = there.findIndex((colour) => colour.id === id);
  if (!moved || (now >= 0 && there[now + 1]?.id === to.before)) return null;
  const rest = colours.filter((colour) => colour !== moved);
  const last = rest.findLastIndex((colour) => groupOf(colour) === to.group);
  const at = to.before === undefined ? (last < 0 ? rest.length : last + 1) : rest.findIndex((colour) => colour.id === to.before);
  if (at < 0) return null;
  const { group: _, ...bare } = moved;
  const next = now >= 0 ? moved : to.group === undefined ? bare : { ...bare, group: to.group };
  return [...rest.slice(0, at), next, ...rest.slice(at)];
}

/** A name for one more, by its number: the first past how many there are that no colour has. */
export function freeName(colours: readonly PaletteColour[], nameOf: (n: number) => string): string {
  const taken = new Set(colours.map((colour) => colour.name));
  // As many tries as could all be taken: words that leave the number out give one name for ever.
  for (let n = colours.length + 1; n <= colours.length * 2 + 1; n += 1) if (!taken.has(nameOf(n))) return nameOf(n);
  return nameOf(colours.length + 1);
}
