// A name in a line that may be too narrow for it, cut in the middle: "Harbour li…2026 final". Of two names that begin alike the end
// is what tells them apart. The part that holds it is a flex line (cut-name.css draws the two halves).
import { createElement as h, type ReactNode } from 'react';
import { middleCut } from './layer-tree-model.ts';

/** The name's halves; a short one is one half, that gives way at its end. */
export function cutName(name: string): ReactNode {
  const cut = middleCut(name);
  return [h('span', { key: 'a', className: 'pu-cut__head' }, cut?.head ?? name), cut ? h('span', { key: 'b', className: 'pu-cut__tail' }, cut.tail) : null];
}
