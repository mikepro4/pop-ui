import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'CurveEditor',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'CurveEditor',
    'CurveTrack',
    'CurveSnap',
    'CurveEditorProps',
  ],
  purpose: 'The graph of values over time: several values overlaid in their tints, the one in hand with its keys and the handles of the segment in hand; value or speed; the segment’s numbers as a cubic-bezier’s four and as influence and speed; keys joined or broken; snapping; several keys eased at once; zoom and pan by the trackpad; the easing library docked beside it.',
  anatomy: [
    { part: 'Editor', measure: 'At least 640 px wide (below, the list folds into a select); rows: a head of 36 px, the body, a foot of at least 34 px; radius 12 on the panel’s ground' },
    { part: 'Head', measure: 'Its name; Value or Speed (two equal halves); a divider; Easy ease, Linear, Hold, Flatten (IconButtons, 2 apart); a divider; Joined, Copy easing, Paste easing; the live note; at the end Snapping, Fit, the zoom read-out (38 px), the library’s button' },
    { part: 'Library', measure: 'EaseLibrary docked at the start, 236 px, open at first; E shows and hides it' },
    { part: 'List', measure: '196 px (144 beside the docked library under 1,300 px): each value a 28 px row (straight, a hairline between), its show button (24 px), a 10 × 2 px tint mark, its name and unit' },
    { part: 'Graph', measure: 'Lanes 16 px in at both ends, 18 px of room above and below; lines a tenth of a second (1 px, 4%), whole and half seconds stronger (8%), a line a frame once a frame is over 8 px' },
    { part: 'Curves', measure: 'The one in hand 1.75 px in its tint; others 1.25 px at 45%; the curve before a preview 1 px dashed at 35%; read every 1.5 px, cuts upright' },
    { part: 'Keys', measure: 'Marks of 9 px on 20 px targets (comfortable 32), shaped as the timeline’s (diamond, circle, square); a joined key with a small bar through it; the first key a circle (it arrives with nothing)' },
    { part: 'Box', measure: 'Round several chosen keys, 12 px out of them: a 1 px line with the eight handles of a selection on a picture, 8 px squares on 20 px targets', note: 'The sides alone where all stand at one value, and on the speed graph; top and bottom alone where all stand at one time; none under a finger' },
    { part: 'Segment in hand', measure: 'A band of the ink at 3% across its span; its two handles (10 px on 22 px targets) and arms in the key colour' },
    { part: 'Speed graph', measure: 'The zero line at 12%; a handle is its influence (sideways, as a level line) and its speed (up and down)' },
    { part: 'Clip', measure: 'Where a value cannot go (an opacity past 0 to 100), the band beyond hatched at 6%' },
    { part: 'Foot', measure: 'The segment: “Opacity 0 to 100 % · 0.20 to 0.70 s”, its easing’s glyph and name, the four numbers (Values of 72 px), then out and in, each with its influence in % and its speed in the unit a second', note: 'The numbers go for an easing without handles: a spring, steps, hold' },
    { part: 'Touch', measure: 'The list folds into a select; a row of tools under the graph (Keyframe before, Keyframe after, Easy ease, Every easing); handles 16 px on 44 px targets; the numbers by the Dial' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Key, KeyMove, TimeClock, TimeModel: see Time model.
// Commit: see useValue.
// EaseChoices, EaseLibraryProps, OwnEase: see EaseLibrary.

export function CurveEditor(props: CurveEditorProps): JSX.Element;

export type CurveTrack = {
  id: string;
  name: string;
  unit: string;
  /** The value's tint: the ink, or a kind hue's slot (styles/kinds.ts); by order when left out: ink 1, then the hues. */
  tint?: 'ink' | KindSlot;
  keys: readonly Key[];
  /** Where the value cannot go, drawn hatched beyond: [0, 100] for an opacity. */
  clip?: readonly [number, number];
};

export type CurveSnap = {
  frames?: boolean;
  keys?: boolean;
  level?: boolean;
};

/** The easings it offers are those a key may arrive by: \`own\` and \`allows\` are of those. */
export type CurveEditorProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** Draws its loading state (the graph's lines and a still curve) until the consumer's tracks are ready; what shows and copies in the head works, and what changes an easing waits. */
  loading?: boolean;
  tracks: readonly CurveTrack[];
  /** The value in hand. */
  active?: string;
  onActive?(id: string): void;
  /** The seconds the graph spans, and the piece's rate. */
  length: number;
  fps: number;
  time?: number;
  clock?: TimeClock;
  mode?: 'value' | 'speed';
  defaultMode?: 'value' | 'speed';
  onMode?(mode: 'value' | 'speed'): void;
  /** Default all on; false: none. ⌃ frees one drag. */
  snap?: CurveSnap | false;
  /** The box round several chosen keys, whose sides stretch them. Default true; none under a finger. */
  box?: boolean;
  /** Key ids, unique across the tracks. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  /** As a hand, a key held down or a number goes; and as an easing of the library is rested on (\`rest:n\`), which is no
   *  choice until its commit: apply it and take it back at \`onCancel\`, and keep it in no history. */
  onInput?(moves: readonly KeyMove[], gesture: string): void;
  /** One gesture's end; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<readonly KeyMove[]>): void;
  /** from: the moves that put back every key the inputs moved. */
  onCancel?(from: readonly KeyMove[], gesture: string): void;
  /** The library docked at the start: open at first, or never. Default true. */
  library?: boolean;
  onSave?(saved: OwnEase): void;
  zoom?: number;
  onZoom?(zoom: number): void;
  model?: TimeModel;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

// Not exported: what the types above are made of.

type KindSlot = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'group';`,
  contract: [
    'Every change is KeyMove lists: onInput each frame of a drag (a key’s time and value, or a segment’s easing), one onCommit at the end (gesture "drag:n", "key:n", "menu:n", "set:n" or "rest:n", label from messages), onCancel on Esc or a lost pointer. The editor draws a drag from its own copy outside React and holds the value range still while a key is dragged, so the key stays under the pointer.',
    'A key drag: time and value together, on frames and to other keys’ times within 6 px; ⇧ holds its time (value only); ⌃ frees it from snapping; on the speed graph a key moves in time alone. The chosen keys of the value go together, held one frame inside the neighbours that are not chosen.',
    'The box round the chosen keys (those of every value that is drawn, not of the one in hand alone) scales them: a side their times about the side across from it, top and bottom their values about the key across from them, a corner both; ⌥ held, about the middle. Each value is scaled in its own range as drawn, so the box stays true to the lines; the ranges stand still meanwhile. onInput tells a KeyMove (row, key, t, v) for every chosen key, worked out from where they stood as the hand took hold; one commit; Esc cancels. Easings and ties stay as they are.',
    'Its limits: times come on frames, where a key within SAME_MOMENT of one is on it, and none changes until the side that is pulled comes to another; two keys of a value stay a frame apart, and a frame from a key that is not chosen; none goes before 0 or past the length. A key at the side across from the one pulled stays exactly where it stood, between two frames too; at a length between two frames it comes to the last frame inside when its own side is pulled. The first to reach a limit stops them all. A value is held at its track’s clip. The box never turns over: it stops at its narrowest, a frame between the nearest two, or all at one value.',
    'A side holds to what a dragged key does, and ⌃ lets go of it; its times are on frames still. A drag that begins inside the box moves all its keys together, as a drag of one key does; a press there chooses none, as on the empty graph. `box={false}` leaves the box out, and with it its keys.',
    'A handle drag on the value graph sets the segment’s curve (x within 0 to 1, y within −4 to 4), snapping to thirds of the time and to level at its key within 6 px; across a joined key (tie) the neighbour’s handle moves so the speed carries through; ⌥ held moves the handle alone and breaks the key. A neighbour that cannot carry the speed (a spring, steps, a hold) stays as it is, and the key is broken and said to be: “Not joined: the speed cannot carry through this keyframe”.',
    'On the speed graph a handle is a pair: sideways its influence (a share of the time), up and down its speed at the key, snapping to a speed of 0 within 6 px; the curve stored is the same cubic-bezier.',
    'An easing rested on in the docked library is drawn on every chosen key’s arriving segment (the curve before it dashed) and told as an input (gesture "rest:n"); leaving it is a cancel; a press keeps it on them all, the one commit of the same gesture.',
    'The four numbers and the influence and speed in the foot are Values: each typed or scrubbed change is one commit. The speeds are off while the segment’s two values are equal.',
    'Easy ease (F9: speed 0 at the key, influence a third), ease in (⇧ F9), ease out (⇧ ⌘ F9), Hold (H), Linear, Flatten (both handles of the chosen keys laid level, so the speed there is 0, each keeping its influence), ] and [ a step stronger and softer within the easing’s own family (`stronger`, of the time model), ⌃ ⌘ V: each on every chosen key, or on the key in hand when none is chosen, one commit.',
    '`own`, easings of your own with their names, are in its library, and one is called by its name wherever it is in hand. `house`, the easings a team keeps, are on a shelf of their own there, called `houseName` (“House”), and by their names too. With `ownInAll` (a draft) All holds those and your own too, and with `tapKeeps` (a draft) one tap on a tile takes an easing, as in EaseLibrary. `allows` says of an easing whether a key may arrive by it: one that may not is not in the library and is not pasted, Linear, or Hold, then has no button and no line in the menu, H holds nothing (what H held it gives back, whatever `allows` says of it), and ] and [ leave a key as it is where the next one is not allowed. What shapes a curve (a handle, a number, F9, Flatten) is told as ever, for your onCommit to refuse.',
    'A spring between keys closer than its duration is said over the segment: “Squeezed to land on the keyframe”.',
    'Zoom from 1 to 12 by a pinch or ⌘ with the wheel about the fingers, ⇧ 1 back to fit; two fingers sideways pan. onZoom tells it; it is no commit.',
    'Right click on a key or a handle: Every easing (E), Easy ease (F9), Ease in (⇧ F9), Ease out (⇧ ⌘ F9), Linear, Hold (H), a separator, Join the keyframe or Break the keyframe (⌥ Click), Copy easing, Paste easing, Copy as CSS, Keep as… (with onSave). On the empty graph: Fit (⇧ 1), Show speed or Show value (⇧ 3), Snapping (a tick), a separator, Select every keyframe (⌘ A), Every value overlaid (a tick).',
    'Never: writes the tracks; renders React per pointer move; a key that passes its neighbour; a time going back inside a curve.',
  ],
  states: [
    { state: 'rest', shows: 'The value in hand with its keys; the others faint; the segment in hand banded with its handles; the foot with its numbers.' },
    { state: 'hover', shows: 'A key ×1.2; a handle 12 px; a list row one step of fill.' },
    { state: 'pressed', shows: 'A key pressed is chosen at once (its accent ring); a handle fills ink 1.' },
    { state: 'focus', shows: 'The editor’s ring is none; the focused key or handle has an accent ring.' },
    { state: 'dragging', shows: 'The key or handle under the pointer, the curve following at once, the range held still, the snap line in the accent while it holds.' },
    { state: 'stretching', shows: 'The box round its keys as they go, the handle in hand filled, and beside the pointer the new length and its share of what it was (“1.20 s, 150%”; up and down the share).' },
    { state: 'keyed', shows: 'The chosen keys in the key colour with their accent rings; a joined key with its bar.' },
    { state: 'empty', shows: 'A value without keys: its row in ink 3, and in the graph “No keyframes: press K on Opacity to add one”. K is the Timeline’s: standing alone, the editor hears none.' },
    { state: 'loading', shows: 'The graph’s lines and a still curve while tracks come: nothing is dragged or changed; the view, Value and Speed and the library still answer.' },
  ],
  keys: [
    { keys: 'F9', does: 'With focus anywhere in the editor but in a field, as every key here: easy ease on the chosen keys.' },
    { keys: '⇧ F9', does: 'Ease in.' },
    { keys: '⇧ ⌘ F9', does: 'Ease out.' },
    { keys: 'H', does: 'Hold; again, back to what they were.' },
    { keys: ']', does: 'A step stronger.' },
    { keys: '[', does: 'A step softer.' },
    { keys: 'E', does: 'Show the docked library, the keyboard in its find field; again, hide it.' },
    { keys: '⇧ 3', does: 'The speed graph; again, the value graph.' },
    { keys: '⇧ 1', does: 'Fit.' },
    { keys: '⌃ ⌘ C', does: 'Copy the easing of the segment in hand.' },
    { keys: '⌃ ⌘ V', does: 'Paste an easing onto every chosen key.' },
    { keys: '← →', does: 'The chosen keys a frame (⇧ ten). On a handle: its time by 0.01 (⇧ 0.1, ⌥ 0.001).' },
    { keys: '⌥ ⇧ ←', does: 'With the box round several chosen keys: its end a frame nearer, the keys between keeping their share of the way.' },
    { keys: '⌥ ⇧ →', does: 'Its end a frame further.' },
    { keys: '↑ ↓', does: 'The chosen keys’ value by a step of their unit (⇧ ten, ⌥ a tenth). On a handle: its value by 0.01 (⇧ 0.1, ⌥ 0.001). In the list: the value before or after.' },
    { keys: ',', does: 'The key before in the value in hand (it becomes the one in hand).' },
    { keys: '.', does: 'The key after.' },
    { keys: '⌘ A', does: 'Every key of the value in hand.' },
    { keys: '↵', does: 'On a key: choose it (⇧ adds it or takes it away). In Keep as…: keep the name typed.' },
    { keys: 'Space', does: 'On a key: choose it, as ↵.' },
    { keys: 'K', does: 'Inside a Timeline (CurvesView) alone: a key of the value in hand at the playhead; where there is one, it goes.' },
    { keys: '⌫', does: 'Inside a Timeline (CurvesView) alone: delete the chosen keys.' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: cancel. Otherwise put back an easing being tried, then choose no key.' },
    { keys: '⇧ F10', does: 'The menu of the key in hand, or of the graph.' },
  ],
  pointer: [
    'A key: press chooses it (⇧ Click adds it or takes it away); drag moves time and value; ⇧ held during the drag, the value only; ⌥ Click joins or breaks it. A press on the empty graph chooses none.',
    'The box round several chosen keys: drag a side or a corner to stretch them, ⌥ held about the middle, ⌃ held free of what a key holds to; drag inside it to move them all.',
    'A handle: drag bends the segment; ⌥ held moves it alone and breaks the key; ⌃ held frees it from snapping; double-click returns it to its corner.',
    'The list: press a name to put that value in hand; its eye shows or hides its curve.',
    'Pinch or ⌘ with the wheel: zoom about the fingers; two fingers sideways: along time.',
    'Right click: the menu of the key or of the graph, never the browser’s.',
  ],
  touch: [
    'One key at a time: a tap chooses it, and Keyframe before and Keyframe after, in a row of 44 px tools under the graph, step along the value in hand; handles 16 px drawn on 44 px targets; the numbers open the Dial.',
    'The library is a sheet (Every easing in the tools): a tap shows an easing on the curve, a second tap keeps it.',
    'One finger on the empty graph pans along time; two zoom and pan; a second finger during a drag cancels it.',
    'A long press on a key or the graph: its menu.',
  ],
  a11y: {
    role: 'A group named by `label` holding the list (listbox; a select where it folds), the graph’s keys (buttons, pressed when chosen) and handles (sliders of two values), the head’s toolbars and the foot’s Values.',
    name: '`label`, default “Curves”; a key “Opacity, keyframe at 0.70 seconds, 100%, Curve”; a handle “Handle leaving the keyframe before” or “Handle arriving at the keyframe”, its value “time 0.33, value 0.00”; a handle of the box “Stretch 4 keyframes from the right”.',
    says: 'After each commit its label and the segment’s new easing (“Easy ease, Opacity 0.20 to 0.70 seconds”) in a polite live region.',
    notes: [
      'The box’s handles are pictures with a name, no stops of the keyboard: ⌥ ⇧ ← and ⌥ ⇧ → stretch the times, and what it comes to is said at the commit.',
      'Every pointer change has a key but the stretch of values: keys by arrows, handles by arrows (0.01, ⇧ 0.1, ⌥ 0.001), easings by keys and by the head’s buttons, the numbers by typing.',
      'Reduced motion: the preview’s dot does not run; nothing else moves.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-radius-asset',
    '--pu-line',
    '--pu-hairline',
    '--pu-key',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-kind-*',
    '--pu-focus-ring',
    '--pu-control-sm',
    '--pu-type',
    '--pu-type-sm',
    '--pu-timeline-key-hit',
    '--pu-easelibrary-dock',
    '--pu-curves-pad',
    '--pu-curves-list',
    '--pu-curves-grid',
    '--pu-curves-grid-strong',
    '--pu-curves-band',
    '--pu-curves-clip',
  ],
  doDont: [
    { do: 'Show the numbers of the segment in hand both ways: the curve’s four numbers, and influence and speed.', dont: 'Hide the numbers behind a dialog.' },
    { do: 'Hold the range still while a key is dragged.', dont: 'Refit the graph under the pointer during a drag.' },
    { do: 'Keep the library docked and in place.', dont: 'Make people leave the curve to find a preset.' },
  ],
  size: 84552,
};
