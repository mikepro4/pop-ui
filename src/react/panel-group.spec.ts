import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'PanelGroup and edges',
  family: 'shell',
  release: '0.2',
  entry: '/react',
  exports: [
    'PanelGroup',
    'PanelLayout',
    'PanelGroupProps',
    'PanelGroupDock',
    'PanelGroupFill',
    'LayoutWhy',
    'PanelGroupDockProps',
  ],
  purpose: 'Panels side by side (or one over another) around one part that takes the rest. Each docked panel resizes by its edge, folds to a 40 px rail (52 under touch), and returns to rest on a double-click of its edge; the group folds them by its own room and remembers a person’s choices.',
  anatomy: [
    { part: 'Group', measure: 'A row or a column; 8 px (--pu-gap) between its parts; exactly one PanelGroup.Fill (the part that takes the rest)' },
    { part: 'Edge', measure: 'A 6 px target (24 under touch) centred in the 8 px gap, 12 px short of each end; cursor col-resize (row-resize in a column)', note: 'At a desk it stays inside the gap; under touch it reaches 8 px over each neighbour' },
    { part: 'Edge line', measure: '2 px, the accent, radius 1, in the middle of the target; shown on hover, focus and drag in 140 ms' },
    { part: 'Size tag', measure: 'While dragged: the size (“240”), or “Fold” under 120 px, in an 11 px weight 600 pill of --pu-accent-fill in --pu-on-accent, 6 px beyond the edge, at the pointer’s place along it' },
    { part: 'Rail', measure: '40 px wide (52 under touch), the panel’s own surface; its first button where the panel’s fold button was, at the panel’s outer edge, so a press twice on one spot folds and opens it', note: 'Its buttons 28 px (44 under touch), 4 px apart, the first centred on the panel’s head. A foot’s rail runs along it, its first button at the end' },
    { part: 'Fold', measure: 'The panel’s size moves to the rail’s in 200 ms on the out curve (0 under reduced motion); never while an edge is dragged', note: 'On the way there the rail is all of the slot, a panel’s ground that closes; what it holds stands at the outer edge from the first frame' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// PanelDock: see Panel.
// MenuEntry: see Menu.

export function PanelGroup(props: PanelGroupProps): JSX.Element;

/** Each docked panel's size and fold, by its id. */
export type PanelLayout = Readonly<Record<string, {
  size: number;
  folded: boolean;
}>>;

export type PanelGroupProps = {
  /** row (default): start and end are the sides. column: start is the top, end the foot. */
  direction?: 'row' | 'column';
  children: ReactNode;
  layout?: PanelLayout;
  defaultLayout?: PanelLayout;
  onLayout?(layout: PanelLayout, why: LayoutWhy): void;
  /** Fold by room. Default true. */
  autoFold?: boolean;
  /** The least the Fill may be along the direction, its air included. Default 560 in a row, 344 in a column. */
  minFill?: number;
  /** Which panels fold first when room runs out. Default: start side first. */
  foldOrder?: readonly string[];
  /** Remember a person's sizes and folds on this device, under this name. */
  storageKey?: string;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * A region of a group that carries its panel's dock itself, its content anything (a component of the consumer's that
 * draws the Panel): known before anything mounts, so a server draws the region docked as the browser will. A Panel
 * with a dock inside any region also registers itself, at any depth; this is for when the first paint matters.
 */
export function PanelGroupDock(props: PanelGroupDockProps): JSX.Element;

/** The part that takes the rest: the picture. */
export function PanelGroupFill(props: {
  children: ReactNode;
  label?: string;
  className?: string;
}): JSX.Element;

/** person: an edge or a fold; room: the group folded by its size; restore: kept choices applied. */
export type LayoutWhy = 'person' | 'room' | 'restore';

export type PanelGroupDockProps = {
  /** The docked panel's id: the Panel inside takes the same id (the edge controls it). */
  id: string;
  dock: PanelDock;
  /** Its name in words (the edge's name, the rail's button, what is said when it folds). */
  title?: string;
  label?: string;
  /** The menu of its rail. */
  menu?: readonly MenuEntry[] | false;
  /** The consumer's own component, which draws the Panel. */
  children: ReactNode;
};`,
  contract: [
    'A Panel inside a PanelGroup honours its dock: side, min, max and rest (all four required together, Panel’s rule). The group draws one edge on each docked panel’s inner side.',
    'Dragging an edge (usePointerDrag: 3 px of slop, the scale the group is drawn at divided out): the panel’s size is written to a CSS variable on its slot at most once a frame, the picture following in the same frame; React hears the start and the end. Below 120 px the tag says “Fold” and the drag shows the rail; released there, the panel folds. Between 120 px and min it is shown at min. Released elsewhere it keeps the size, held to min and max: one onLayout(layout, "person"), or none when nothing changed.',
    'Esc or a lost pointer during a drag puts the size back and calls nothing.',
    'A double-click on the edge returns the panel to rest; on a folded panel’s edge (the rail’s inner side) it opens the panel at rest.',
    'Folding (by the fold button, ↵ on the edge, a drag under 120 px, or room) moves the panel to its rail in 200 ms; the rail is the panel’s dock.rail, or, when none is given, a rail of one IconButton that opens it, named messages.frame.open(title). The button is there above a rail of yours too. Focus that was in the panel goes to that button, and back to the fold button on opening. What a side panel holds keeps the width it has open: the edge covers and uncovers it, and nothing in it wraps or is laid out again on the way (a Panel that is the region’s own child).',
    'The region of a docked side panel is a container of its width (container-type: inline-size). An @container rule of yours inside it asks the region, unless a container nearer to it answers.',
    'By room (`autoFold`): the Fill needs `minFill` along the direction; when the group is too small, panels go from rest to min together, then fold to rails one by one in foldOrder (default: the start side first), the others back at rest; when it grows they come back in the reverse order. Worked out from the panels’ own numbers, never from the window’s width; state changes only when a bound is crossed.',
    'Of a docked panel and its rail one is seen, and an act waits for that one only. The other is drawn once the page has been painted, a little at a time, and the next act comes before it; in the drawing that folds the panel or opens it, what comes into view is there with everything. What is hidden goes on hearing of everything (its effects run, its keys answer), and while something it has put out on the page has the keyboard, a dialog or a popover, it is drawn with the rest. A handler in it may for a moment be the one of an earlier drawing, so it counts on from what the state is: `set((n) => n + 1)`, not `set(n + 1)`.',
    'A person’s sizes and folds win until the group crosses into another state of room; with storageKey they are kept on the device and applied after the first paint, on the state of room they were made on.',
    'Controlled by layout and onLayout (why: "person", "room" or "restore"), or uncontrolled with defaultLayout; a panel’s own dock.size and dock.folded, when given, win for that panel.',
    'A Panel drawn inside a component of yours docks once it has rendered; wrap that component in PanelGroup.Dock, with the same id and dock, so a server draws it docked too.',
  ],
  states: [
    { state: 'rest', shows: 'The edge invisible in the 8 px of air; the panels at their sizes.' },
    { state: 'hover', shows: 'Over an edge: the 2 px accent line in 140 ms and the resize cursor.' },
    { state: 'focus', shows: 'An edge focused by the keyboard: its 2 px accent line and, at once, its tooltip.' },
    { state: 'dragging', shows: 'The line held, the size tag at the pointer, the panel and the picture following exactly; under 120 px the rail and “Fold”.' },
    { state: 'disabled', shows: 'A panel whose dock has min equal to max: no edge drawn; its fold button still folds it.' },
  ],
  keys: [
    { keys: '← →', does: 'On an edge: the panel 8 px narrower or wider (toward or away from its side).' },
    { keys: '⇧ ← →', does: 'On an edge: 40 px.' },
    { keys: '↑ ↓', does: 'On an edge in a column: the panel 8 px taller or shorter (⇧: 40 px).' },
    { keys: 'Home', does: 'On an edge: the panel to its least; a folded one opens there.' },
    { keys: 'End', does: 'On an edge: the panel to its most; a folded one opens there.' },
    { keys: '↵', does: 'On an edge: fold the panel, or open it.' },
    { keys: 'Esc', does: 'During a drag: put the size back.' },
  ],
  pointer: [
    'Drag an edge: resize; under 120 px: fold.',
    'Double-click an edge: back to rest (and open, when folded).',
    'Rest on an edge 350 ms: a tooltip with the panel’s name, its size, “Drag to resize, double-click for 240”, and “Fold the layers”.',
    'Right click, inside a context-menu provider: on an edge, Fold or Open and Back to its rest; on a rail’s ground, the panel’s `menu`, else the same two lines. Without a provider there is no menu there, nor the browser’s.',
  ],
  touch: [
    'Under the touch scope the docked panels stay panels. Edges keep their 8 px gap but take a 24 px target that reaches 8 px over each neighbour; a finger drags one after 8 px of travel. A rail is 52 px wide with 44 px buttons.',
    'The phone’s form, with sheets in the panels’ place, is EditorShell’s.',
  ],
  a11y: {
    role: 'Each edge is a focusable separator (the APG Window Splitter pattern) with aria-orientation, aria-valuenow, aria-valuemin, aria-valuemax, aria-valuetext and aria-controls the panel.',
    name: 'messages.frame.widthOf(title): “Width of the layers” (heightOf for a column).',
    says: 'The edge’s value is “240 pixels”, or “Layers folded”. A fold or an opening by a button, a key or the edge’s menu is said in a polite live region: “Layers folded”, “Layers open”. One by a drag or by room is not.',
    notes: [
      'A folded panel’s body is inert and out of the tab order; its rail takes its place in it.',
      'Reduced motion: folds jump; the line appears without a fade.',
    ],
  },
  tokens: [
    '--pu-gap',
    '--pu-accent',
    '--pu-on-accent',
    '--pu-ground-panel',
    '--pu-type-sm',
    '--pu-weight-title',
    '--pu-control-md',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-edge-hit',
    '--pu-edge-line',
    '--pu-rail',
  ],
  doDont: [
    { do: 'Give every docked panel min, max and rest, and a rail that still selects or adds.', dont: 'Dock a panel that folds to nothing.' },
    { do: 'Put a panel’s fold button at its outer edge, where the rail’s open button lands.', dont: 'Put the fold button at the head’s inner end, so the open button appears far from the pointer.' },
    { do: 'Let the edge sit in the gap between surfaces.', dont: 'Lay an edge over the panel’s scrollbar or the picture.' },
  ],
  size: 36195,
};
