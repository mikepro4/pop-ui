'use client';
// The consumer's named colours, given once to every colour part inside. A value that follows a named colour keeps its
// id, never its name, and is drawn with the palette's colour of the moment: a named colour changed moves every value
// that follows it, with no commit of theirs.
import { createContext, createElement, useContext, type JSX, type ReactNode } from 'react';

/** A colour as a value: its colour (#rrggbb, or #rrggbbaa when not opaque) and, when it follows one, the named colour's id. */
export type LinkedColour = { value: string; link?: string };

/** A named colour of the consumer's: the id links follow, a name, its colour, and the name of its group. */
export type PaletteColour = { id: string; name: string; value: string; group?: string };

const NONE: readonly PaletteColour[] = [];
const PaletteContext = createContext<readonly PaletteColour[]>(NONE);

/** Gives the palette to every colour part inside. */
export function PaletteProvider(props: { colours: readonly PaletteColour[]; children: ReactNode }): JSX.Element {
  return createElement(PaletteContext.Provider, { value: props.colours }, props.children);
}

export function usePalette(): readonly PaletteColour[] {
  return useContext(PaletteContext);
}

/** The named colour a value follows, while the palette has it. */
export function followed(colour: LinkedColour, palette: readonly PaletteColour[]): PaletteColour | undefined {
  return colour.link === undefined ? undefined : palette.find((named) => named.id === colour.link);
}

/** The colour a linked value is drawn with: the named colour's current colour, else its own. */
export function resolveColour(colour: LinkedColour, palette: readonly PaletteColour[]): string {
  return followed(colour, palette)?.value ?? colour.value;
}
