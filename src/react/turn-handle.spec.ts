import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Turn handle',
  family: 'canvas',
  release: '0.3',
  entry: '/draft',
  exports: [
    'TurnHandle',
    'TurnHandleProps',
  ],
  purpose: 'Turn a box of your own about a point, inside its CanvasView, by pulling just outside a corner: the cursor becomes the turning arrow drawn for that corner, a read-out under the box says the angle, ⇧ keeps to steps of 15°, and the release is one commit. Under touch, a round knob above the box does the same. In a SelectionBox it is the `turn` prop.',
  anatomy: [
    { part: 'Zones', measure: 'Four, one outside each corner: 20 × 20 px, their middle 15 px out along the diagonal, turned with the box; invisible (in a SelectionBox a handle comes first where the two meet)' },
    { part: 'Cursor', measure: 'The turning arrow drawn for that corner on screen (Cursors: eight drawings at 45° steps), shown at once over a zone and held on <html> for the gesture' },
    { part: 'Read-out', measure: 'A pill 8 px under the box with the angle, while it is turned and no longer (“−8°”; to a tenth of a degree with ⌥)' },
    { part: 'Box', measure: 'Yours, and drawn by you: `box`, in the frame’s units with its turn' },
    { part: 'Touch knob', measure: 'Under touch: a 13 px white circle with a dark and a light ring on a 1 px stalk, its middle 24 px above the box’s top middle, a 44 px target, the same size at every zoom' },
  ],
  api: `import type { JSX } from 'react';
// Box, Point: see Hit-test interface.
// Commit: see useValue.

/** Turns a box of your own, inside its \`CanvasView\`. */
export function TurnHandle(props: TurnHandleProps): JSX.Element;

export type TurnHandleProps = {
  /** The box that is turned, in the frame's units, with its turn: a thing's own, or the one round several. */
  box: Box;
  /** What it turns about, in the frame's units. Default the box's middle. */
  pivot?: Point;
  /** The degrees ⇧ keeps to. Default 15. */
  step?: number;
  /** The turn now, in degrees: at most once a frame. */
  onInput(turn: number, gesture: string): void;
  /** Once, at the release. Return false when you do not take it. */
  onCommit(commit: Commit<number>): void;
  /** The gesture is taken back; \`back\` is the turn it began from, or the one somebody else has given it meanwhile. */
  onCancel?(gesture: string, back: number): void;
  /** Nothing turns it, and nothing is drawn. */
  disabled?: boolean;
  /** Its name, and what a commit is called. Default "Turn". */
  label?: string;
};`,
  example: `function Turning({ src }: { src: string }) {
  const [turn, setTurn] = useState(0);
  const history = useHistory({ keys: true });
  const box = { x: 380, y: 170, w: 200, h: 200, turn };
  return (
    <div style={{ height: 480 }}>
      <CanvasView label="Poster" frame={{ width: 960, height: 540 }}>
        <img src={src} alt="" style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, rotate: turn + 'deg' }} />
        <TurnHandle box={box} onInput={(next) => setTurn(next)} onCancel={(_, back) => setTurn(back)}
          onCommit={(c) => { setTurn(c.value); history.record(c, setTurn); }} />
      </CanvasView>
    </div>
  );
}`,
  contract: [
    'A press in a zone and 3 px of travel (8 under a finger) starts a turn about `pivot` (the box’s middle by default): the angle is the turn at the press plus what the pointer has gone round, in whole degrees, unbounded (a full turn and more is kept, never wrapped to 0); ⇧ keeps it to steps of 15° (`step`) from 0, ⌥ to tenths of a degree, both read as it goes.',
    'onInput(turn, gesture) at most once a frame: draw your box by it. One onCommit({ value, from, gesture: "drag:n", label }) on release; a turn that ends where it began commits nothing; Esc, a lost pointer or a second finger: onCancel(gesture, back), `back` the turn to draw again.',
    'SelectionBox with `turn` draws the four zones round its own box and tells the turn in its Transform (turn and pivot), as its one commit: it needs no TurnHandle.',
    'Keys turn with focus anywhere in the picture but a field: ⌥ ⌘ ↑ one degree clockwise and ⌥ ⌘ ↓ back, ⇧ for a step of 15°; a held key is one commit.',
    'Never: a visible ring of handles for turning at a desk (the zones are where the cursor says so); a turn that wraps 359° to 0 under the hand; a commit per move.',
  ],
  states: [
    { state: 'rest', shows: 'Nothing drawn: the zones are invisible; over one, the turn cursor at once.' },
    { state: 'hover', shows: 'Over a zone: the turning arrow for that corner.' },
    { state: 'dragging', shows: 'The turning arrow follows the angle, and the read-out says it.' },
    { state: 'disabled', shows: 'With `disabled`: no zones and no knob.' },
  ],
  keys: [
    { keys: '⌥ ⌘ ↑', does: 'With focus in the picture: turn 1° clockwise (with ⇧, 15°).' },
    { keys: '⌥ ⌘ ↓', does: 'Turn 1° back (with ⇧, 15°).' },
    { keys: '⇧ Drag corner', does: 'Turn in steps of 15°.' },
    { keys: '⌥ Drag corner', does: 'Turn by tenths of a degree.' },
    { keys: '↑ → ↓ ←', does: 'On the knob: ↑ and → turn 1° clockwise, ↓ and ← back (with ⇧, 15°).' },
    { keys: 'Esc', does: 'During a turn: put it back.' },
  ],
  pointer: [
    'Hover just outside a corner: the turn cursor; press and drag round: the turn.',
    'Double-click a zone: the turn back to 0 as one commit.',
    'Right click: nothing of its own; never the browser’s.',
  ],
  touch: [
    'The same, as a knob: a finger cannot find an invisible zone, so under the touch scope a round knob stands above the box’s top middle on a stalk; dragged round, it turns; a 44 px target the same size at any zoom.',
    'A two-finger twist turns nothing: two fingers are always the view.',
  ],
  a11y: {
    role: 'None of its own at a desk (the zones are pointer shortcuts for keys that exist); the touch knob is a slider (role slider, aria-valuenow the turn in degrees, “30°” as its text).',
    name: '`label`, default “Turn”.',
    says: 'After a turn by keys or pointer: “Turned to 30 degrees”, once, politely; on the knob the slider’s own value says it.',
    notes: [
      'Every whole degree a pointer turns by, the keys turn by too (⌥ ⌘ ↑ and ↓).',
      'Nothing of it animates.',
    ],
  },
  tokens: [
    '--pu-cursor-turn-nw',
    '--pu-handle-hit',
    '--pu-over-ground',
    '--pu-over-line',
    '--pu-turn-zone',
    '--pu-turn-out',
    '--pu-turn-knob',
    '--pu-turn-stalk',
  ],
  doDont: [
    { do: 'Let the cursor say where turning starts.', dont: 'Draw a ring of turn handles over the picture at a desk.' },
    { do: 'Keep the angle unbounded while dragging.', dont: 'Snap 359° to 0 under the hand.' },
  ],
  size: 12938,
};
