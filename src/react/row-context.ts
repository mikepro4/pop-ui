'use client';
// What a ValueRow.Custom tells the control it holds, so that the control joins the row without being wired to it: the
// row's name (which labels the control), what the row says of its value (its sentence, the key state, the link, a
// reason), whether the value is keyed in time (the control's tint), whether the row is off, and the lines of its menu
// (a text field's own menu ends with them). A surface that floats out of the row (a popover, a sheet) is not in it: it
// gives null, so a field inside one is named by its own label. A control reads all this through useRow, which also asks
// the page: one drawn elsewhere by a consumer's own portal is not in the row either.
//
// A number part (Angle, Pair, ValueRange) tells the row about itself too (useInRow): its numbers are the row's value,
// not a consumer's text fields, and under a finger a tap on the row may open its Dial.
import { createContext, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import type { MenuEntry } from './menu-lines.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { Keyed } from './value.ts';

export type RowAround = {
  /** The element that holds the row's name. */
  nameId: string;
  /** The element that holds what the row says after the control's value; none when it says nothing. */
  saidId: string | undefined;
  keyed: Keyed;
  disabled: boolean | string;
  /** The row's own menu lines, read as a menu opens. */
  lines(): readonly MenuEntry[];
  /** The text fields of the row: each keeps what is typed in it, called before a line of the row's menu runs. */
  typing: Set<() => void>;
  /** The row's key, for what a part draws in its own sheet: with the keyboard in the row, K is the row's to hear. */
  onKey(): void;
  /** The number part now in the row, or null as it goes. */
  hold(part: RowPart | null): void;
};

export type RowPart = {
  /** What a tap on the row does, where the row is one line that opens a Dial. */
  open: (() => void) | undefined;
  /** A finger's hold opened the row's menu: what the press under it began is taken back. */
  release: () => void;
};

export const RowContext = createContext<RowAround | null>(null);

/** The row the control at `element` stands in, or null: with none round it, or drawn elsewhere in the page. */
export function useRow(element: RefObject<Element | null>): RowAround | null {
  const row = useContext(RowContext);
  const [apart, setApart] = useState(false);
  // After every drawing: a control still loading has no element yet.
  useBrowserLayoutEffect(() => {
    if (row && element.current) setApart(!element.current.closest('.pu-value-row'));
  });
  return apart ? null : row;
}

/**
 * Tells the row about a number part, for as long as it stands there: `open` (which must keep between renders), what a
 * hold takes back, and what keeps a number being typed as a line of the row's menu runs.
 */
export function useInRow(row: RowAround | null, open: (() => void) | undefined, ways: { release(): void; keep(): void }): void {
  const latest = useRef(ways);
  latest.current = ways;
  const { hold, typing } = row ?? {};
  useBrowserLayoutEffect(() => {
    if (!hold) return;
    hold({ open, release: () => latest.current.release() });
    return () => hold(null);
  }, [hold, open]);
  useEffect(() => {
    if (!typing) return;
    const keep = (): void => latest.current.keep();
    typing.add(keep);
    return () => void typing.delete(keep);
  }, [typing]);
}
