'use client';
// The words of a find, marked where they stand in a name: a layer's row by its tree's `query`, a value's row by what
// Inspector.Found says was looked for. A row's own control is not a result: what stands in it, and what floats out of it,
// is given no words.
import { createContext, createElement as h, useContext, type ReactNode } from 'react';

/** What was looked for, for the names of the rows inside. */
export const FoundContext = createContext<readonly string[]>([]);

/** The words found in `name`, as its rows are to mark them; none when no word of the search stands in it. */
export function useFoundIn(name: string): readonly string[] {
  const words = useContext(FoundContext);
  const lowered = name.toLowerCase();
  return words.map((word) => word.trim().toLowerCase()).filter((word) => word !== '' && lowered.includes(word));
}

/** The name in pieces, each word (in small letters) marked at its first place. Of two that begin at one letter, the longer. */
export function marked(name: string, words: readonly string[], piece: 'mark' | 'span', className: string): ReactNode {
  const lowered = name.toLowerCase();
  const spans: [number, number][] = [];
  for (const word of words) {
    const at = lowered.indexOf(word);
    if (at >= 0) spans.push([at, at + word.length]);
  }
  if (!spans.length) return name;
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: ReactNode[] = [];
  let from = 0;
  spans.forEach(([a, b], i) => {
    if (a < from) return;
    if (a > from) out.push(name.slice(from, a));
    out.push(h(piece, { key: i, className }, name.slice(a, b)));
    from = b;
  });
  if (from < name.length) out.push(name.slice(from));
  return out;
}
