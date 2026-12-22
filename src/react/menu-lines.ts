'use client';
// What both forms of a menu share, the desk's list (menu.ts) and the phone's sheet of lines (menu-sheet.ts): the
// lines' types, which lines can act, and the typeahead. Kept apart so that each form is a file of its own and neither
// imports the other's.
import { useCallback, useEffect, useRef, type ReactNode } from 'react';

export type MenuItem = {
  id: string;
  label: string;
  /** What it does, in a few words, on a second line under its label. It widens a menu only so far, and then wraps. */
  more?: string;
  icon?: ReactNode;
  /** As the key table writes them, a Mac's order: "⌥ ⌘ C". Shown as the platform writes them; not at all where it has
   *  no form of them (both ⌃ and ⌘, off a Mac) and `otherKeys` gives none. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  /** Quiet text at the end where there are no keys: a value. */
  hint?: ReactNode;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
  danger?: boolean;
  /** A tick line: choosing it flips the tick and the menu stays open. */
  checked?: boolean;
  /** A submenu. */
  items?: readonly MenuEntry[];
  onSelect?(): void;
};

export type MenuEntry = MenuItem | { type: 'separator' } | { type: 'label'; label: string };

/** Letters typed within this many ms of each other are read as one word. */
const TYPEAHEAD_MS = 600;

/** Whether an entry is a line (not a separator or a group's label). */
export const isItem = (entry: MenuEntry): entry is MenuItem => !('type' in entry);
/** Whether a line cannot act: disabled, with or without its reason. */
export const isOff = (item: MenuItem): boolean => item.disabled !== undefined && item.disabled !== false;

/** The id of a line's second line, from the line's own. */
export const moreId = (line: string): string => `${line}-more`;

/** How a line with a second one is read: by its label, then what it does, then why it is off. */
export function saysMore(item: MenuItem, id: string, reasonId: string | undefined): { 'aria-label'?: string; 'aria-describedby'?: string | undefined } {
  if (item.more === undefined) return { 'aria-describedby': reasonId };
  return { 'aria-label': item.label, 'aria-describedby': [moreId(id), reasonId].filter(Boolean).join(' ') };
}

/**
 * Typeahead as a small buffer: each letter is added to it and it empties itself TYPEAHEAD_MS after the last one. A
 * word is looked for from the line in hand; one letter, or the same letter typed again and again, from the line after
 * it, so pressing it again walks through the lines it starts.
 */
export function useTypeahead(): (letter: string, labels: readonly (string | null)[], from: number) => number {
  const buffer = useRef({ letters: '', clear: undefined as ReturnType<typeof setTimeout> | undefined });
  useEffect(() => () => clearTimeout(buffer.current.clear), []);
  return useCallback((letter, labels, from) => {
    const b = buffer.current;
    clearTimeout(b.clear);
    b.letters += letter.toLowerCase();
    b.clear = setTimeout(() => {
      b.letters = '';
    }, TYPEAHEAD_MS);
    const first = b.letters.charAt(0);
    const oneLetter = [...b.letters].every((c) => c === first);
    const word = oneLetter ? first : b.letters;
    const start = oneLetter ? from + 1 : Math.max(from, 0);
    for (let step = 0; step < labels.length; step += 1) {
      const index = (start + step) % labels.length;
      if (labels[index]?.toLowerCase().startsWith(word)) return index;
    }
    return -1;
  }, []);
}
