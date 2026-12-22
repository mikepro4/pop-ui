'use client';
// What a ValueRow.Custom tells the control it holds, so that the control joins the row without being wired to it: the
// row's name (which labels the control), what the row says of its value (its sentence, the key state, the link, a
// reason), whether the value is keyed in time (the control's tint), whether the row is off, and the lines of its menu
// (a text field's own menu ends with them). A surface that floats out of the row (a popover, a sheet) is not in it: it
// gives null, so a field inside one is named by its own label.
import { createContext } from 'react';
import type { MenuEntry } from './menu-lines.ts';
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
};

export const RowContext = createContext<RowAround | null>(null);
