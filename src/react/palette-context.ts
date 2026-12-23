'use client';
// The consumer's named colours, given once to every colour part inside. A value that follows a named colour keeps its
// id, never its name, and is drawn with the palette's colour of the moment: a named colour changed moves every value
// that follows it, with no commit of theirs.
import { createContext, createElement, useContext, type JSX, type ReactNode } from 'react';
import type { ColourStop } from '../colour/stops.ts';

/** A colour as a value: its colour (#rrggbb, or #rrggbbaa when not opaque) and, when it follows one, the named colour's id. */
export type LinkedColour = { value: string; link?: string };

/** A named colour of the consumer's: the id links follow, a name, its colour, and its group: the name of one, or the id
 *  of one of the provider's `groups`. */
export type PaletteColour = { id: string; name: string; value: string; group?: string };

/** A group of named colours: the id a colour's `group` gives, and what it is called. */
export type PaletteGroup = { id: string; name: string };

const NONE: readonly never[] = [];
const PaletteContext = createContext<readonly PaletteColour[]>(NONE);
const GroupsContext = createContext<readonly PaletteGroup[]>(NONE);

/** Gives the palette to every colour part inside. `groups`: the order of its groups and what they are called, where a
 *  colour's `group` is an id and not a name. */
export function PaletteProvider(props: { colours: readonly PaletteColour[]; groups?: readonly PaletteGroup[]; children: ReactNode }): JSX.Element {
  return createElement(PaletteContext.Provider, { value: props.colours }, createElement(GroupsContext.Provider, { value: props.groups ?? NONE }, props.children));
}

export function usePaletteGroups(): readonly PaletteGroup[] {
  return useContext(GroupsContext);
}

export function usePalette(): readonly PaletteColour[] {
  return useContext(PaletteContext);
}

const namedBy = (link: string | undefined, palette: readonly PaletteColour[]): PaletteColour | undefined => (link === undefined ? undefined : palette.find((named) => named.id === link));

/** The named colour a value follows, while the palette has it. */
export function followed(colour: LinkedColour, palette: readonly PaletteColour[]): PaletteColour | undefined {
  return namedBy(colour.link, palette);
}

/** The colour a linked value is drawn with: the named colour's current colour, else its own. */
export function resolveColour(colour: LinkedColour, palette: readonly PaletteColour[]): string {
  return followed(colour, palette)?.value ?? colour.value;
}

/**
 * A value, or a stop of `Stops`, once a commit of the palette is done: one that followed a colour the commit took away has
 * the colour it was drawn with, and follows none; any other is handed back as it is. Give each of yours through it as you
 * keep the commit, and nothing in the picture changes as a colour is deleted. Keep both in ONE record of your history: two
 * of them, under the commit's gesture, are one step of undo that gives back the colour and not the links.
 */
export function letGo<T extends LinkedColour | ColourStop>(one: T, commit: { from: readonly PaletteColour[]; value: readonly PaletteColour[] }): T {
  const link = 'value' in one ? one.link : one[2];
  const had = namedBy(link, commit.from);
  if (!had || namedBy(link, commit.value)) return one;
  if (!('value' in one)) return [one[0], had.value] as readonly unknown[] as T;
  const { link: _, ...own } = one;
  return { ...own, value: had.value } as T;
}
