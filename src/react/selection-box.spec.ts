import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'SelectionBox',
  family: 'canvas',
  release: '0.2',
  entry: '/draft',
  exports: [
    'SelectionBox',
    'Transform',
    'invertTransform',
    'HandleAt',
    'SelectionBoxProps',
    'transformBox',
    'HowChosen',
    'SnapEdge',
    'SnapEdges',
    'Snapper',
    'Cursor',
    'Grab',
    'Spot',
    'Taker',
  ],
  purpose: 'What is chosen on the picture, inside its CanvasView: a press chooses one thing, ⇧ adds or takes out, ⌘ reaches through groups; the box round the chosen things carries eight handles and the size, and moves, resizes and, with `turn`, turns them, one commit a gesture. POP UI draws it and runs the gestures; the consumer says what is where (the hit-test interface) and applies the transform.',
  anatomy: [
    { part: 'Box', measure: 'Round one thing its own box, turned as it is; round several the upright one; a 1 px violet line (--pu-canvas-select) just outside it with half a pixel of dark round that, straight, no radius', note: 'Each chosen thing of several is outlined too, at 50%' },
    { part: 'Handles', measure: 'Eight: four corners and four sides, each an 8 px white square, radius 2, with a 1.5 px ring of black at 55%, on a 20 px target that reaches into the box by a quarter of its side at most, so the middle is always left to move it by', note: 'A box with a side under 24 px on the screen shows its corners only, and the squares of a very small one stand round it; under touch the corners only' },
    { part: 'Turning', measure: 'With `turn`: four unseen places of 20 px, one outside each corner, where the cursor becomes a turning arrow; under touch a 13 px white knob on a stalk, 24 px over the box, with a 44 px target' },
    { part: 'Read-out', measure: 'The size in the frame’s units (“541 × 406”), 8 px under the box (12 under touch), an 11 px weight 600 pill of --pu-accent-fill with white words; its angle (“−8°”) while it is turned; hidden while a hand moves the box', note: '`readout` gives words of your own, or none with false' },
    { part: 'Cursor', measure: 'The arrow over a thing and while it is moved (no hand, no move cursor); over the handles nwse, nesw, ew and ns resize, turned with the box' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// Box, HitTest, Point: see Hit-test interface.
// Commit: see useValue.
// MenuPlace: see ContextMenu and registry.

/** What is chosen on a picture, inside its \`CanvasView\`: chosen by a press, moved, resized and turned by a hand or the
 *  keys, one commit a gesture. */
export function SelectionBox(props: SelectionBoxProps): JSX.Element;

/**
 * A gesture's change of the chosen things: each point p of them becomes pivot + (p − pivot) × (sx, sy) + (dx, dy), then
 * turned about the pivot. A gesture of these parts does one of the three. \`boxes\` is the same said thing by thing, and
 * what to apply: they are whole units where units are whole, with no dust, and a commit's \`from\` carries the first ones.
 */
export type Transform = {
  ids: readonly string[];
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  /** Degrees about the pivot, clockwise. */
  turn: number;
  pivot: Point;
  /** The turn of the axes sx and sy act along: a turned thing is resized along its own. Absent, the frame's. */
  along?: number;
  /** The handle a resize is pulled by: words may take their size from a corner and their width from a side. */
  handle?: HandleAt;
  /** Where this leaves each thing it changes, by id: the chosen ones, and what a chosen group holds (\`HitTest.membersOf\`). */
  boxes?: Readonly<Record<string, Box>>;
};

/**
 * The transform that undoes one: the same things and pivot, the scales inverted, the travel and the turn taken back (the
 * turn first). By the arithmetic; the \`from\` of a commit has the first \`boxes\` themselves (\`undoing\`).
 */
export function invertTransform(t: Transform): Transform;

export type HandleAt = (typeof HANDLES)[number];

export type SelectionBoxProps = {
  /** What is where, from your own model: give a new one when the things change. */
  hit: HitTest;
  /** What is chosen, by id. While nothing is, a keyboard has nothing here to come to: offer the things in a list as well. */
  selected: readonly string[];
  /** \`ids\` is the whole selection after it. Never a step of history. Return false when you do not take it: what was
   *  pressed is not dragged then. */
  onSelect(ids: string[], how: HowChosen): void;
  /** Where a gesture is now: draw it, store nothing. At most once a frame. */
  onInput(transform: Transform, gesture: string): void;
  /** A gesture's end, once: apply \`value\`; \`from\` undoes it. Return false when you do not take it. */
  onCommit(commit: Commit<Transform>): void;
  /** The gesture is taken back. \`back\` leaves everything where it was, for a picture that has drawn its inputs. */
  onCancel?(gesture: string, back: Transform): void;
  /** Which handles the chosen things take: words may take sides and corners, a mark its corners only. Default all eight;
   *  under a finger, and on a box too small for more, the corners. */
  handles?: readonly HandleAt[] | ((ids: readonly string[]) => readonly HandleAt[]);
  /** The least a side becomes, in the frame's units. Default 1. */
  minSize?: number;
  /** The words under the box, or false for none. Default its size, in the frame's units. */
  readout?: false | ((box: Box) => string);
  /** A double press on a chosen thing, or ↵ (then \`at\` is null): go into the group, or type in place. */
  onOpen?(id: string, at: Point | null): void;
  /** Whether it can be turned: by the places outside its corners, by a knob under a finger, by ⌥ ⌘ ↑ and ↓. \`step\`: the
   *  degrees ⇧ keeps to (15); \`pivot\`: what it turns about (its middle). */
  turn?: boolean | {
    step?: number;
    pivot?: Point;
  };
  /** Not read: this part does not snap, draw an area or outline what the pointer is over. */
  snap?: {
    to: readonly ('edges' | 'middles' | 'frame' | 'things')[];
    within: number;
  };
  marquee?: boolean;
  hover?: boolean;
  /** What the selection is called, where the things have no names of their own (\`HitTest.nameOf\`). */
  label?: string;
  /** Drawn on the box, in its own pixels and turned with it. A control among them is given \`pointer-events: auto\`: its
   *  presses and its keys are its own. */
  children?: ReactNode;
};

/**
 * A box as a transform leaves it, by the arithmetic alone: for a thing \`boxes\` does not name. A box pulled off its own
 * axes (a turned one among several that are resized unevenly) cannot lean: it keeps its turn, and its sides are as long as
 * they would have become.
 */
export function transformBox(t: Transform, box: Box): Box;

/** What was done to a selection: \`ids\` is always the whole of it after. \`add\` is what an area drawn with ⇧ does. */
export type HowChosen = 'replace' | 'add' | 'toggle';

export type SnapEdge = 'start' | 'middle' | 'end';

/** What of a box may be lined up now, across and down: nothing on an axis the hand is kept off, and in a resize only the
 *  side that is pulled. */
export type SnapEdges = {
  x: readonly SnapEdge[];
  y: readonly SnapEdge[];
};

export type Snapper = {
  /**
   * Where a box should stand that the hand has here: upright, in the frame's units. The answer is taken as it is, and not
   * rounded to whole units again. \`moving\` is what is held, the same array through the whole gesture; \`free\`: ⌃ is down,
   * and nothing should hold it.
   */
  snap(box: Box, moving: readonly string[], edges: SnapEdges, free: boolean): Box;
  /** The gesture is over, however it ended. */
  clear(): void;
};

/** A cursor by its name in the stylesheet (\`data-pu-cursor\`, \`data-pu-gesture\`). */
export type Cursor = 'arrow' | 'grab' | 'resize-ns' | 'resize-ew' | 'resize-nwse' | 'resize-nesw' | \`turn-\${HandleAt}\`;

/** What a part does with a press it takes. */
export type Grab = {
  /** What the press does at once, by what the application gives now: a field elsewhere has kept what was typed in it. A
   *  mouse's and a pen's as they come down; a finger's, which may be the first of two or a hold, before its tap or its drag. */
  begin?(): void;
  /** The release, when the press has not travelled. */
  tap?(spot: Spot): void;
  /** It has travelled past the slop (3 px, 8 for a finger): what is dragged is this. False: there is nothing to drag after
   *  all. Left out, its travel is offered to the part asked next; \`null\`, nothing is dragged and nobody else is asked. */
  start?: ((from: Spot) => boolean | void) | null;
  /** At most once a frame. The picture may have moved under the pointer too: \`spot\` is where it is on it now. */
  move?(spot: Spot, gesture: string): void;
  end?(spot: Spot, gesture: string): void;
  /** Esc, a second finger, a pointer that is lost, the part or the view that goes. */
  cancel?(gesture: string): void;
  /** However it ended, a press that never travelled too. */
  done?(): void;
  /** The cursor wherever the pointer goes, from the drag's start to its end. */
  cursor?: Cursor | 'carry' | 'pan';
};

/** A place of the picture a pointer is at, and the keys held with it. */
export type Spot = {
  /** In the area's own pixels. */
  px: Point;
  /** In the frame's units. */
  at: Point;
  /** How many of the area's pixels one unit takes there. */
  scale: number;
  /** How near a thing counts as on it, in the frame's units: 4 px of the screen, 14 under a finger. */
  slack: number;
  touch: boolean;
  shift: boolean;
  alt: boolean;
  /** ⌘ on a Mac, Ctrl elsewhere. */
  command: boolean;
  /** ⌃, or Ctrl. */
  control: boolean;
};

/**
 * A part that takes presses. A finger's hold is never offered to it (the ground's menu opens first), and \`over\` is asked as
 * the pointer moves, not as ⌘ goes down or up over one that rests.
 */
export type Taker = {
  /** Who is asked first: see \`ORDER\`. */
  order: number;
  /** What it does with a press there; null where that is not its own. Nothing is chosen yet: that is for \`begin\`. */
  press?(spot: Spot): Grab | null;
  /** The pointer rests here (null: elsewhere, or on what is asked before): the cursor, where the place is this part's. */
  over?(spot: Spot | null): Cursor | undefined;
  /** A double press; true when it is this part's. */
  double?(spot: Spot): boolean;
  /** A right click or a hold; true when it has opened its menu. */
  menu?(spot: Spot, place: MenuPlace): boolean;
};

// Not exported: what the types above are made of.

/** A box's eight handles, clockwise from the middle of its top. */
const HANDLES: readonly ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];`,
  example: `type Thing = BoxThing & { colour: string };

function Poster({ start }: { start: readonly Thing[] }) {
  const [things, setThings] = useState(start);
  const [selected, setSelected] = useState<string[]>([]);
  const [drawn, setDrawn] = useState<Transform | null>(null);
  const history = useHistory({ keys: true });
  const hit = useMemo(() => createBoxHitTest(things), [things]);
  const place = (t: Transform) => setThings((now) => now.map((one) => ({ ...one, box: t.boxes?.[one.id] ?? one.box })));
  return (
    <div style={{ height: 480 }}>
      <CanvasView label="Poster" frame={{ width: 960, height: 540 }}>
        {things.map(({ id, box, colour }) => {
          const { x, y, w, h, turn = 0 } = drawn?.boxes?.[id] ?? box;
          return <div key={id} style={{ position: 'absolute', left: x, top: y, width: w, height: h, rotate: turn + 'deg', background: colour }} />;
        })}
        <SelectionBox turn hit={hit} selected={selected} onSelect={(ids) => setSelected(ids)}
          onInput={(t) => setDrawn(t)} onCancel={() => setDrawn(null)}
          onCommit={(c) => { setDrawn(null); place(c.value); history.record(c, place); }} />
      </CanvasView>
    </div>
  );
}`,
  contract: [
    'A press: hit.at(point, false, slack) with a slack of 4 screen pixels (14 under a finger) in frame units; a thing chooses it (onSelect([id], "replace")), with ⇧ toggles it in or out, with ⌘ reaches the innermost thing (deep) and, pressed again on the same spot, the one under it (hit.under); the ground chooses nothing (onSelect([], "replace")), unless ⇧ is held. A press on a chosen thing of several keeps the several for a drag; released without travel it chooses that thing alone. Choosing is never a step of history.',
    'A drag of a chosen thing, or from anywhere inside the box, moves them by whole units; a drag of a handle resizes them, the opposite side or corner held (⌥: from the middle; ⇧: keeping the proportion on a corner; a side always one axis), to no less than `minSize`. It starts after 3 px of travel (8 for a finger); ⇧ during a move holds it to one axis.',
    'With `turn`, a drag from just outside a corner, or of the knob, turns them about their middle (or `pivot`) by whole degrees; ⇧ keeps to steps of 15° (`step`), ⌥ turns by tenths. A double-click there turns one thing back to 0.',
    'onInput(transform, gesture) at most once a frame while the box and its handles are moved by style, outside React; on release one onCommit({ value, from, gesture: "drag:n", label }), label “Move”, “Resize” or “Turn”. transform.boxes says where each thing is left, by id: apply those. `from` holds the boxes they began in, so history.record(c, apply) undoes by applying it. A gesture that ends where it began commits nothing.',
    'Esc during a gesture, a pointer that is lost, or a held thing that goes, is locked, or is changed by somebody else: onCancel(gesture, back), nothing committed; `back` has the boxes to draw again.',
    'Arrows move the chosen things one frame unit (⇧ ten); a held key’s steps are inputs, and one commit on key up.',
    'A double-click on a chosen thing calls onOpen(id, at), and ↵ with one thing chosen onOpen(id, null): go into a group, or start typing in place. With no gesture in hand Esc is left to you: up one group, then nothing chosen.',
    'A press takes a locked thing (hit.locked) for the ground. Chosen by `selected` (from a list) it is outlined and shows no handles.',
    'The box is drawn from hit.boxOf for each chosen id through the view; when the view or the things change, it is placed again in the same frame. `children` are drawn on the box.',
    '`snap`, `marquee` and `hover` are not read: it does not snap, draw an area or outline what the pointer is over.',
    'Never: a hand cursor; a pen or a hand tool (the picture is always a selection, adding is separate); a handle whose target covers the box’s middle; a rounded selection outline; a commit per move.',
  ],
  states: [
    { state: 'rest', shows: 'The 1 px outline, the eight handles, the size read-out under the box.' },
    { state: 'hover', shows: 'Over a handle: its resize cursor, and its ring grows to 2 px; just outside a corner, with `turn`: the turning arrow; over the box’s middle: the arrow, which it keeps while the box is moved.' },
    { state: 'pressed', shows: 'A pressed handle’s square fills with the outline’s violet until it is pulled.' },
    { state: 'focus', shows: 'The selection takes the keyboard as one element (a group) with an even 1.5 px accent ring 2 px outside its line, shown once a key is used, never by a press.' },
    { state: 'dragging', shows: 'Moving: the read-out hidden. Resizing: it follows the size. Turning: it says the angle.' },
    { state: 'disabled', shows: 'Locked: the outline in ink 3, no handles, “Locked” in the read-out’s place.' },
    { state: 'mixed', shows: 'Several chosen: one box round all, each thing outlined at 50%; the read-out says the whole box. Locked ones among them are outlined in ink 3 and stay where they are.' },
  ],
  keys: [
    { keys: '← → ↑ ↓', does: 'With focus on the box: move the chosen things one unit (a held key is one commit).' },
    { keys: '⇧ ← → ↑ ↓', does: 'Ten units.' },
    { keys: '⇧ Click', does: 'Add to the selection, or take out.' },
    { keys: '⌘ Click', does: 'The deepest thing under the pointer; again, the one under it.' },
    { keys: '⇧ Drag', does: 'Keep a move to one axis; a corner’s resize to its proportions; a turn to steps of 15°.' },
    { keys: '⌥ Drag handle', does: 'Resize from the middle; outside a corner, turn by tenths of a degree.' },
    { keys: '⌥ ⌘ ↑ ↓', does: 'With `turn`: turn 1° clockwise, or back.' },
    { keys: '⌥ ⇧ ⌘ ↑ ↓', does: 'The same, by 15° (`step`).' },
    { keys: '↵', does: 'With one thing chosen: onOpen, to go into a group or type in place.' },
    { keys: 'Esc', does: 'During a gesture: put it back. Otherwise yours.' },
    { keys: '⇥', does: 'With focus on the box: choose the next thing by hit.nextOf (⇧ ⇥ the one before), leaving after the last; without nextOf, leave.' },
  ],
  pointer: [
    'Press a thing: choose it; ⇧: add or take out; ⌘: through groups.',
    'Drag a chosen thing or the box: move. Drag a handle: resize. Drag from just outside a corner, with `turn`: turn.',
    'Double-click a chosen thing: onOpen.',
    'Right click: what is under the pointer becomes the selection first (unless it is in it), then its menu, with a ContextMenuProvider round it; never the browser’s.',
    'Wheel and pinch belong to the view.',
  ],
  touch: [
    'A tap chooses; a drag from anywhere inside the box moves what is chosen. Corners only, 13 px squares with 44 px targets, the same size at any zoom; with `turn`, the knob over the box turns it.',
    'A second finger landing during a move cancels it and becomes the view’s pinch; the thing goes back.',
    'A long press on a thing: its menu as a sheet of lines, where it has one; a double tap: onOpen.',
  ],
  a11y: {
    role: 'A group (role group) that takes focus, standing for the chosen things; its handles are aria-hidden and not focusable (the arrows move what they move). The knob under touch is a slider, “Turn”.',
    name: '“Title, chosen. The arrow keys move it.”, by hit.nameOf, else `label`, else “One thing” or “3 things”; locked adds “It is locked.”.',
    says: 'After a move, a resize or a turn, by keys or pointer: the new place, size or angle once, politely (“Title, 120, 48”, “541 by 406”, “Turned to 30 degrees”). With focus on the box, another choice says its name.',
    notes: [
      'Every move and turn the pointer gives, the keys give too; a size has no key here, so offer it as numbers beside the picture.',
      'Nothing of it animates.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-accent-fill',
    '--pu-on-accent',
    '--pu-ink-3',
    '--pu-handle-hit',
    '--pu-type-sm',
    '--pu-weight-title',
    '--pu-focus-ring',
    '--pu-selection-line',
    '--pu-selection-handle',
    '--pu-selection-readout-gap',
    '--pu-selection-least',
  ],
  doDont: [
    { do: 'Implement the hit-test interface from your own model and let SelectionBox draw and drag.', dont: 'Hit-test by the DOM’s stacking of your picture’s elements: a canvas or WebGL picture has none.' },
    { do: 'Apply transform.boxes in onCommit as one step of history.', dont: 'Write to your document on every onInput.' },
    { do: 'Give words sides and corners and an icon corners only (handles).', dont: 'Offer side handles that squash a thing that must keep its proportion.' },
  ],
  size: 41740,
};
