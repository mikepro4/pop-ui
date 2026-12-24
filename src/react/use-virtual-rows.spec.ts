import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useVirtualRows',
  family: 'hooks',
  release: '0.2',
  entry: '/react',
  exports: [
    'useVirtualRows',
    'VirtualRowsOptions',
    'VirtualRows',
  ],
  purpose: 'Draws only the rows of a long list that are in view, and six either side, over a spacer as tall as all of them, so a list of thousands scrolls as lightly as a list of thirty. The layer tree, the layers rail, the list of chats and the font picker are built on it.',
  anatomy: [
    { part: 'Threshold', measure: 'Past 40 rows (threshold) the list is virtual; at 40 or fewer every row is drawn and the hook only measures' },
    { part: 'Window', measure: 'first = the first row whose bottom is below the scroller’s top, less 6 (`overscan`); last = the last row whose top is above its foot, plus 6' },
    { part: 'Pitch', measure: 'The row’s height plus the gap; measured from the first drawn row and measured again when that row’s height changes (a change of scope), unless rowHeight is given', note: 'Compact 28 px (29 with the hairline between), touch 52' },
    { part: 'Spacer', measure: 'The list’s own height set to pad × 2 + count × pitch; each drawn row placed absolutely at pad + index × pitch' },
    { part: 'Pinned', measure: 'The rows given in `pinned`, always drawn whatever the window', note: 'Give the focused row and the rows being dragged, so that neither loses its element' },
    { part: 'Sticky', measure: 'Optional: the row `stickyFor` names for the window’s first row, given back as `sticky`; the component draws it at the top' },
  ],
  api: `import type { CSSProperties, RefObject } from 'react';

export function useVirtualRows(options: VirtualRowsOptions): VirtualRows;

export type VirtualRowsOptions = {
  count: number;
  /** The element that scrolls (a panel's body). */
  scroller: RefObject<HTMLElement | null>;
  /** The list inside it, when it does not start at the scroller's top: its offset is measured. Default: the scroller itself. */
  list?: RefObject<HTMLElement | null>;
  /** A fixed row height in px. Default: measured from the first drawn row, again whenever its height changes. */
  rowHeight?: number;
  /** Space between rows in px (a hairline row sets 0). Default 0. */
  gap?: number;
  /** Space above the first row and below the last. Default 0. */
  pad?: number;
  /** Rows drawn either side of the window. Default 6. */
  overscan?: number;
  /** At or under this many rows every row is drawn. Default 40. */
  threshold?: number;
  /** Rows that stay drawn wherever the window is: the focused row, rows being dragged. */
  pinned?: readonly number[];
  /** For a tree: the index of the row to keep stuck at the top when the window starts at first (its nearest group above), or null. */
  stickyFor?: (first: number) => number | null;
  /** One of several lists in a scroller: what stands over it there (how many rows, say). With another answer the list is
   *  somewhere else, though nothing of its own has changed, and its window is read again. */
  above?: number | string;
};

export type VirtualRows = {
  /** True past the threshold. */
  virtual: boolean;
  /** The indices to draw, in order: the window, the overscan and the pinned rows. */
  indices: readonly number[];
  first: number;
  last: number;
  /** The row to draw stuck at the top, if any. */
  sticky: number | null;
  /** On the list element: its height (the spacer) and position relative. */
  listProps: {
    style: CSSProperties;
    'data-virtual'?: '';
  };
  /** On each drawn row: its place, and a ref on the first row for measuring. */
  rowProps(index: number): {
    style: CSSProperties;
    'data-index': number;
    ref?: (element: HTMLElement | null) => void;
  };
  /** Scroll so the row is in view: nearest moves the least; third puts it a third of the way down; start at the top. */
  scrollToIndex(index: number, how?: 'nearest' | 'third' | 'start'): void;
  /** The row at a point in the list's own pixels (for a drag), or -1. */
  indexAt(y: number): number;
};`,
  example: `function LongList({ names, onPick }: { names: readonly string[]; onPick: (name: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(0);
  const rows = useVirtualRows({ count: names.length, scroller, pinned: [focused] });
  return (
    <div ref={scroller} style={{ overflowY: 'auto', height: 540 }}>
      <div role="list" aria-label="Names" {...rows.listProps}>
        {rows.indices.map((i) => (
          <div key={i} role="listitem" aria-setsize={names.length} aria-posinset={i + 1} {...rows.rowProps(i)}>
            <button type="button" onFocus={() => setFocused(i)} onClick={() => onPick(names[i]!)}>{names[i]}</button>
          </div>
        ))}
      </div>
    </div>
  );
}`,
  contract: [
    'At or under the threshold every row is drawn in the flow (no absolute places, no spacer) and indices is every index: a short list behaves as plain markup. A long list whose row is not measured yet, as on a server, draws its first 13 rows in the flow.',
    'Past it, the hook reads the scroller’s scrollTop and height on scroll (passive, joined to one animation frame) and on resize (a ResizeObserver), works out first and last, and sets React state only when first, last or sticky change: a scroll of less than one row draws nothing new.',
    'The list’s offset inside the scroller and the scale it is drawn at (getBoundingClientRect height over offsetHeight) are measured, so the window is right inside a page drawn at 50%.',
    'The pitch is measured from the first drawn row and measured again when that row’s height changes, so the same list is right in the compact scope (28 px) and under a finger (52 px) without a prop. One list has one row height.',
    'Pinned rows are drawn wherever the window is: pass the focused row (so the element that has the keyboard is never removed) and the rows being dragged.',
    'scrollToIndex(nearest) scrolls only when the row is outside the window less one pitch at the top and at the foot, then by the least amount; third puts the row a third of the way down; start puts it at the top.',
    'The hook draws nothing and sets no roles: the component gives each row its role and aria-setsize and aria-posinset (a tree also aria-level), so a screen reader counts the whole list, not the rows in the page.',
    'Never: a React render per scroll frame; a pinned row dropped from the page.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None of its own: the component that uses it binds the keys and calls scrollToIndex.' },
  ],
  pointer: [
    'Wheel and two fingers scroll the scroller as usual; the window follows within the frame.',
    'indexAt(y) gives a drag the row under the pointer from the list’s own pixels, rows that are not drawn included.',
  ],
  touch: [
    'The same hook: the pitch is measured, so 52 px rows under a finger need nothing more.',
    'A flick’s momentum scrolls through rows not yet drawn; the overscan of six covers the frame in which they arrive.',
  ],
  a11y: {
    role: 'None of its own: the component’s rows carry their roles (treeitem, option, row).',
    name: 'None.',
    says: 'Nothing itself: write aria-setsize and aria-posinset on each row, so that a row carries its place in the whole list.',
    notes: [
      'Pin the focused row, so that moving the keyboard through a list of thousands never loses focus to a removed element.',
      'Find in the page (the browser’s ⌘ F) cannot reach rows that are not drawn: give a long list a find of its own.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Pass the focused row and the dragged rows as pinned.', dont: 'Let the row with the keyboard scroll out of the page and be removed.' },
    { do: 'Put aria-setsize and aria-posinset on every row.', dont: 'Leave a screen reader counting only the rows in the page.' },
    { do: 'Let the row’s own CSS decide its height and let the hook measure it.', dont: 'Write the height into the script, where it disagrees with the touch scope.' },
  ],
  size: 1741,
};
