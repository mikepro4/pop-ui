import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Handles',
  family: 'picture',
  release: '0.1',
  entry: '/react',
  exports: [
    'Handle',
    'HandleKind',
    'HandleProps',
    'TagCorner',
  ],
  purpose: 'The six handles a control on a picture needs: point (a place), shape (an outline’s end, side or corner), ring (a radius), knob (a turn, on a stalk), bar (a gap or a padding, by an edge) and path (a point of a path, added and removed). Each is small to see and 20 px to hit (32 comfortable, 44 under a finger), has a dark and a light ring so it reads on any picture, names itself and its value, owns its drag, and moves by the arrows as exactly as by the pointer.',
  anatomy: [
    { part: 'Target', measure: '--pu-handle-hit across (20 px compact, 32 comfortable, 44 touch), a true circle, centred on its place', note: 'A bar’s target is 20 × 44, long as the bar is' },
    { part: 'point', measure: 'A dot of 10 px in white, or of 12 px in its `colour` with a light rim', note: 'A place' },
    { part: 'shape', measure: 'A square of 8 px, radius 2, white', note: 'An end, a side or a corner of an outline' },
    { part: 'ring', measure: 'A hollow ring of 12 px, 2 px of white', note: 'A radius; also any handle shown at the picture’s edge' },
    { part: 'knob', measure: 'A dot of 8 px in the accent on a 1.5 px stalk in the accent from `stalk`, what it turns', note: 'A turn. Place it --pu-handle-knob-away (30 px; 40 comfortable, 52 touch) past that end, so their targets never touch' },
    { part: 'bar', measure: 'A pill of 6 × 32 px in the accent, across the way it moves: upright for x, flat for y', note: 'A gap or a padding' },
    { part: 'path', measure: 'A dot of 8 px in white on its line; the line is the consumer’s', note: 'A point of a path: ⌫ removes it' },
    { part: 'Rings', measure: 'Every mark: a ring of 1.5 px of black at 55% and a shadow of 0 1px 3px at 50%, so it reads on light and dark alike; chosen: an accent ring as well, reaching 3.5 px' },
    { part: 'Tag', measure: 'Optional: a short mark (a light’s number) in white on a dark plate at a corner of the mark; seen only' },
    { part: 'Touch', measure: 'The mark doubled (a point 20 px) with its ring and a 4 px halo of white at 24% round it; 44 px to hit', note: 'The halo shows a thumb where the target ends' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Mods: see Frame.
// Commit: see useValue.
// MenuEntry: see Menu.

/** One handle. Placed by the Frame it stands in, from shares of the picture. */
export function Handle(props: HandleProps): JSX.Element | null;

export type HandleKind = 'point' | 'shape' | 'ring' | 'knob' | 'bar' | 'path';

export type HandleProps = {
  kind: HandleKind;
  /** Its place in shares of the picture; may lie outside 0 to 1 (drawn at the edge as a ring). */
  x: number;
  y: number;
  /** Its name: "Light 2", "Length". */
  label: string;
  /** Its value, spoken and shown on rest: "across 0.41, down 0.62". */
  value?: string;
  /** The words Undo shows for its drag. Default the label. */
  action?: string;
  selected?: boolean;
  /** Its fill (a point: the colour of what it places). */
  colour?: string;
  /** A short mark drawn small beside it (a light's number, as its list says it): seen only, for its name says it. */
  tag?: string;
  /** The corner of the mark its tag stands at. Default the upper right. */
  tagAt?: TagCorner;
  /** A bar's axis, or a point held to one axis. Default both (a bar: x). */
  axis?: 'x' | 'y' | 'both';
  /** A knob's stalk starts here, in shares of the picture. */
  stalk?: {
    x: number;
    y: number;
  };
  /** An arrow's step, in shares. Default 0.01 (⇧ ten times, ⌥ a tenth). */
  step?: number;
  /** The number its value says first and the range it moves in (a light's across, in the arrangement's units), for
   *  assistive technology. Default the place across in shares of the picture, from 0 to 1. */
  range?: {
    now: number;
    min: number;
    max: number;
  };
  /** The press, before any drag: choose here (⇧ adds). */
  onPress?(mods: Mods): void;
  onInput(at: {
    x: number;
    y: number;
  }, mods: Mods, gesture: string): void;
  /** One gesture's end; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<{
    x: number;
    y: number;
  }>): void;
  onCancel?(from: {
    x: number;
    y: number;
  }, gesture: string): void;
  /** A path's point: ⌫ removes it. */
  onRemove?(): void;
  /** Its menu: lines, or a function that builds them as the menu opens (so they read what is true then). */
  menu?: readonly MenuEntry[] | false | (() => readonly MenuEntry[]);
  disabled?: boolean | string;
  ref?: Ref<HTMLButtonElement>;
};

/** A corner of a handle's mark, where its tag stands. */
export type TagCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';`,
  example: `function Turn() {
  const [angle, setAngle] = useState(-30);
  const middle = { x: 0.5, y: 0.5 };
  const turn = (angle * Math.PI) / 180;
  const toAngle = (p: { x: number; y: number }) => Math.round((Math.atan2(p.y - middle.y, p.x - middle.x) * 180) / Math.PI);
  return (
    <Frame title="Turn" ratio={1}>
      <Handle kind="knob" label="Angle" value={angle + ' degrees'} stalk={middle}
        x={middle.x + Math.cos(turn) * 0.3} y={middle.y + Math.sin(turn) * 0.3}
        onInput={(p) => setAngle(toAngle(p))} onCancel={(from) => setAngle(toAngle(from))}
        onCommit={(c) => setAngle(toAngle(c.value))} />
    </Frame>
  );
}`,
  contract: [
    'It owns its drag (usePointerDrag, units of the picture’s shares through the Frame’s view, the scale divided out): onPress at the press; after 3 px (8 for a finger) onInput(at, mods, gesture) at most once a frame with ⇧ ⌥ ⌘ read on every move; one onCommit({ value, from, gesture: "drag:n", label: action }) on release; onCancel(from) on Esc, a lost pointer or a second finger. A drag that ends where it began commits nothing and is told as onCancel. It stands in a Frame, and not inside anything turned: there it would drift by the turn.',
    'The arrows move it by step (0.01 of the picture), ⇧ ten times, ⌥ a tenth; each press is one commit (gesture "key:n"), a held key one commit on key up. A bar, and any handle with an `axis` of x or y, moves only along it.',
    'What the place means (an angle from a knob, a radius from a ring) is the consumer’s: the handle reports places; ⇧ to snap a turn to 15° and the like is the consumer’s to read from the mods of onInput.',
    'Drawn at the picture’s edge as a ring when its place lies outside what is shown; dragged from there without a jump.',
    'Its tooltip after 350 ms says its name and value; its accessible name is the same words.',
    'Never: a mark with no dark ring round it; a drag that renders React per move inside the handle.',
  ],
  states: [
    { state: 'rest', shows: 'The mark with its ring and its shadow.' },
    { state: 'hover', shows: 'The mark ×1.2 in 140 ms; the arrow (a bar: ew-resize or ns-resize).' },
    { state: 'pressed', shows: 'onPress is called at once, so that you choose it (`selected`, the accent ring); the cursor kept while it moves.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the mark, from the keyboard only (:focus-visible), parted by a gap from the mark and from the ring of a chosen one.' },
    { state: 'dragging', shows: 'data-dragging; the mark follows the pointer exactly, no easing.' },
    { state: 'disabled', shows: 'Not drawn when its Frame is disabled; a single disabled handle at 40% with its reason in the tooltip.' },
  ],
  keys: [
    { keys: '← →', does: 'Across by its step (⇧ ten, ⌥ a tenth), unless it is held to y.' },
    { keys: '↑ ↓', does: 'Up and down by its step, the same way, unless it is held to x.' },
    { keys: '⌫', does: 'A path’s point: remove it.' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: put it back.' },
    { keys: '⇧ F10', does: 'Its menu, or with none the picture’s.' },
  ],
  pointer: [
    'Press: onPress (choose). Drag: its place follows; ⇧ ⌥ ⌘ are passed with every move.',
    'Rest 350 ms: its name and value.',
    'Right click: its menu, or with none the picture’s; never the browser’s.',
  ],
  touch: [
    '44 px to hit. With `selected` given, a tap chooses it first and only then does a drag move it.',
    'A second finger during its drag cancels it and puts it back (two fingers are the view).',
    'A long press: its menu as a sheet of lines; with no menu, its name and value over it for 1,400 ms.',
  ],
  a11y: {
    role: 'A slider of two values (role slider, aria-roledescription “handle”, aria-valuenow the first value, aria-valuetext saying both: “across 0.41, down 0.62”), moved by the arrows. aria-valuenow is the place across (down, when it is held to y), or `range` when given. Chosen is said in the description, “Chosen”.',
    name: 'Its label and value: “Light 2, across 0.41, down 0.62”.',
    says: 'Its value text: `value`, or its place, “across 0.41, down 0.62”. It follows what you give, so give `value` anew as it moves. The handle has no live region of its own.',
    notes: [
      'Every mark has a dark ring round it, so its light or accent face shows on white, on black and on anything between.',
      'Forced colours: the mark in Canvas with an edge of CanvasText, chosen and focused ringed in Highlight.',
      'Reduced motion: no growth on hover.',
    ],
  },
  tokens: [
    '--pu-handle-hit',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-duration-fast',
    '--pu-handle-dot',
    '--pu-handle-dark',
    '--pu-handle-shadow',
    '--pu-handle-chosen',
    '--pu-handle-knob-away',
    '--pu-handle-halo',
    '--pu-handle-near',
    '--pu-handle-halo-width',
    '--pu-handle-grow',
    '--pu-handle-colour',
    '--pu-handle-size',
  ],
  doDont: [
    { do: 'Choose the kind by what it sets: a place, an outline, a radius, a turn, a gap, a path.', dont: 'Draw a seventh look for one control.' },
    { do: 'Name the handle and its value.', dont: 'Leave a handle as a dot with no name.' },
    { do: 'Keep a knob --pu-handle-knob-away past what it turns.', dont: 'Let a knob’s target touch the end it turns.' },
  ],
  size: 30142,
};
