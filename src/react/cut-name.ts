// A name in a line that may be too narrow for it, cut in the middle: "Harbour li…2026 final". Of two names that begin alike the end
// is what tells them apart. The part that holds it is a flex line; where that is a container named pu-name, the end keeps more in a
// wide one and gives way whole in the narrowest (cut-name.css draws the halves).
import { createElement as h, type ReactNode } from 'react';
import { middleCut } from './middle-cut.ts';

/** The halves of a long name; null for one that stands whole. The end is the one that a narrow line has room for, and what a wide
 *  one keeps besides is the last of the start. */
export function cutHalves(name: string): ReactNode[] | null {
  const cut = middleCut(name, 7);
  if (!cut) return null;
  const { head, tail } = cut;
  const start = middleCut(name)?.head ?? head;
  const more = head.slice(start.length);
  return [
    h('span', { key: 'a', className: 'pu-cut__head' }, more ? [h('span', { key: 'a', className: 'pu-cut__start' }, start), h('span', { key: 'b', className: 'pu-cut__more' }, more)] : head),
    h('span', { key: 'b', className: 'pu-cut__tail' }, tail),
  ];
}

/** A name in its halves; a short one is one half, that gives way at its end. */
export const cutName = (name: string): ReactNode => cutHalves(name) ?? h('span', { className: 'pu-cut__head' }, name);
