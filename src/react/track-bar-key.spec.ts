import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Track, Bar, Key',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'TrackProps',
    'BarProps',
    'KeyProps',
  ],
  purpose: 'The three parts a timeline’s rows are drawn with: a track (one value’s row of keys, with a faint line of how the value runs), a bar (a span of time with its two ends, in its kind’s hue) and a key, whose shape says how the value arrives at it (a diamond eased, a circle linear, a square held). The Timeline draws them; renderRow lets a consumer draw a row of its own with them.',
  anatomy: [
    { part: 'Track', measure: 'A row of 20 px (bars look), 24 (blocks), 16 (dope); touch 44', note: 'A faint line of how the value runs, from its least to its most: 1 px of its bar’s hue at 40% across the lane (the ink at 16% without a hue; none in dope), so a rise, a wait and a jump are seen without playing' },
    { part: 'Key target', measure: '20 × 20 px, centred on its moment; touch 44 × 44' },
    { part: 'Key mark', measure: 'Diamond 6.5 px turned 45° (9.2 across) for a curve, a spring or points; a ring of 9 px with a 2 px stroke for linear; a square of 8 px with its top-left quarter cut away for steps, whole for hold. Touch: 9, 12 and 11 px', note: 'In the key colour, cut from what is under it by a 1.5 px ring of the ground' },
    { part: 'Key states', measure: 'Hover: 2 px larger in a lighter key colour (140 ms). Chosen: a second ring, 3 px, in the accent. Dragging: chosen and a shadow, the time tag above. Cannot be followed: a dashed ring of 1 px in ink 2 at 3 px out' },
    { part: 'Time tag', measure: 'A pill of --pu-accent-fill 1 px above the key: 10 px weight 600 in white, 2 px by 5 px of padding, tabular; “1.12 s”' },
    { part: 'Bar', measure: '3 px in from its row’s top and bottom, radius 5, at least 4 px wide; its hue at 34%, its name (with its `ordinal`, where it has one) 11 px weight 500 in ink 1, 7 px from its start, cut', note: 'A group’s bar: 6 px in, radius 4, the ink at 7%, with no name on it' },
    { part: 'Bar ends', measure: 'The 7 px at each end take the pointer (ew-resize); a grip of 2 × 8 px, white at 85%, shows on hover and when chosen' },
    { part: 'Bar states', measure: 'Hover: the hue at 40%. Chosen: 44% and an even 1.5 px accent ring inside. Dragging: and a shadow, the moving end’s time in a tag. Locked: stripes of the hue, 4 px, turned −45°, no grips. Hidden: its lane at 35%, the bar at 40%' },
    { part: 'Summary keys', measure: 'A folded bar’s keys, all of them, as diamonds of 4 px at 80% at its foot, not pressable', note: 'So a folded row still says where its keys are' },
    { part: 'Run', measure: 'Keys nearer than 10 px to one another are drawn as one pill 7 px tall over their span', note: 'A press on it chooses them all; zoom in to take one' },
  ],
  api: `import type { ReactNode } from 'react';
// EaseKind, Key: see Time model.
// RenderProp: see Value.

export type TrackProps = {
  row: TrackRow;
};

export type BarProps = {
  row: BarRow;
};

export type KeyProps = {
  row: string;
  k: Key;
  selected?: boolean;
  render?: RenderProp<{
    selected: boolean;
    kind: EaseKind;
    shape: KeyShape;
  }>;
};

// Not exported: what the types above are made of.

/** A value over time. Here as on a bar and a group:
 *  \`ordinal\`: the number that tells a row from the others of its name, drawn after the name ("#2") and said with it. It is yours to
 *  count; left out, the name stands alone.
 *  \`height\`: a height of the row's own, in px or as a length of CSS ("var(--strip)"), from --pu-timeline-sub-dope (16 px, 44 under a
 *  finger) to 160. Left out, it is as tall as its kind is in the look. */
type TrackRow = {
  kind: 'track';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  depth?: number;
  hue?: Hue;
  keys: readonly Key[];
  unit?: string;
  format?(value: number): string;
};

type BarRow = {
  kind: 'bar';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  depth?: number;
  hue?: Hue;
  icon?: ReactNode;
  from: number;
  to: number;
  open?: boolean;
  locked?: boolean;
  /**
   * What a move of its group leaves in place, with the rows by moment. \`end\`, for a layer that lasts to the scene's end: it
   * begins later or earlier with its keys, and its end stays and holds nothing back, down to a bar of one frame. Its keys
   * hold the group as any others do: one that stands at the scene's end lets nothing go later. \`both\`, for what repeats
   * under a layer: it stays whole, with its keys, and is not counted as a layer, nor in the group's span. By itself a
   * pinned bar is dragged as any other.
   */
  pinned?: 'end' | 'both';
  hidden?: boolean;
  actions?: ReactNode;
};

/** A key's shape, from the kind of the easing it arrives with: the value jumps (square), runs straight (circle) or eases (diamond). */
type KeyShape = 'diamond' | 'circle' | 'square';

/** A row's kind hue: one of the foundations' slots (styles/kinds.ts), as its attribute value or as a number. */
type Hue = KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;

type KindSlot = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'group';`,
  example: `function Rows({ rows }: { rows: readonly TimelineRow[] }) {
  const [time, setTime] = useState(0);
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} rows={rows}
      renderRow={(row, parts) => (row.kind === 'bar' && row.locked ? <parts.Bar row={{ ...row, name: row.name + ' (locked)' }} /> : null)}>
      <Timeline.Ruler />
      <Timeline.Playhead />
    </Timeline>
  );
}`,
  contract: [
    'A key’s shape comes from the model’s kind of its easing: linear a ring; hold and steps a square (the value jumps); curve, spring and points a diamond. A spelling the model cannot follow keeps its diamond and wears the dashed ring: it plays straight.',
    'A key never changes itself: its press, its drag and its keys are the Timeline’s (choose, move, popover).',
    'A track’s faint line is drawn from the model (valueAt, every 1.5 px of a stretch that is curved), so it shows what plays.',
    'A bar’s two ends trim it and its body moves it; a locked bar shows its stripes and takes no drag; a group’s bar takes none either (its rows are moved).',
    'Rows are straight (radius 0) and parted by a hairline; nothing of a row is drawn along one of its edges in colour.',
    'Inside renderRow, parts.Track, parts.Bar and parts.Key draw with every behaviour of the Timeline’s own rows; a row of the consumer’s own that holds keys must draw them with Key to keep the drags and the keys.',
    'Never: a key’s state told by colour alone (chosen is also a ring, dragging also the tag); a bar’s chosen state drawn as a line along one edge; a key drawn over the name column.',
  ],
  states: [
    { state: 'rest', shows: 'Keys in the key colour in their shape; bars in their hue at 34%; a chosen key with its accent ring, a chosen bar at 44% with its even accent ring.' },
    { state: 'hover', shows: 'A key 2 px larger and lighter in 140 ms; a bar at 40% with its end grips.' },
    { state: 'pressed', shows: 'A key is chosen on the press; a bar too.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the key’s target, or inside the bar.' },
    { state: 'dragging', shows: 'Keys lifted with a shadow and the time tag; a bar with its shadow and the moving end’s time.' },
    { state: 'disabled', shows: 'A locked bar: stripes, no grips, the cursor default; keys of a timeline without onKeysCommit: no drag cursor.' },
    { state: 'keyed', shows: 'A key on the playhead: drawn as at rest (the row’s diamond says it is here).' },
    { state: 'loading', shows: 'With the Timeline’s `loading`: each lane one still bar over 40% of its width that breathes once in 1.6 s.' },
  ],
  keys: [
    { keys: '← →', does: 'On a key that has chosen keys: moves them a frame (⇧ ten). On a bar: that bar. One commit when the key is let go, however long it was held.' },
    { keys: '↵', does: 'On a key: its popover.' },
    { keys: '⌫', does: 'Delete the chosen keys (⌦ too).' },
    { keys: '⇧ F10', does: 'The menu of the key or the bar in focus.' },
  ],
  pointer: [
    'A key: press chooses it and moves the playhead to it; drag moves the chosen keys; double-click opens its popover; right click its menu.',
    'A bar: drag the body or an end; right click its menu; a press on a locked bar chooses it and moves nothing.',
    'Rest a mouse on a key for 350 ms: its tooltip, the key’s name (row, time, value, kind) and, when it cannot be followed, the sentence messages.timeline.cannotFollow.',
  ],
  touch: [
    'The same parts at touch sizes: rows 44 px, key marks about 12 px on 44 px targets, bar ends 16 px each.',
    'A tap chooses; a drag on what is chosen moves it with the time in a loupe above the finger; a long press opens the menu as a sheet.',
  ],
  a11y: {
    role: 'A key: a focusable gridcell of its row (aria-roledescription “keyframe”, aria-selected when chosen): ↵ opens its popover and Space plays, as everywhere in the timeline, so it is never a native button (whose Space would press it). A bar: a gridcell as well (aria-roledescription “bar”) whose description gives its span. A track: a row.',
    name: 'A key: messages.ease.keyAt(row, seconds, value, kind), “Opacity, keyframe at 0.90 seconds, 100%, eased”. A bar: its name, described by “from 0.40 to 3.00 seconds”.',
    says: 'After a move: the commit’s label and the new time (“Move keyframes, 1.25 seconds”) in a polite live region.',
    notes: [
      'The shape is never the only sign of the easing: the name says it.',
    ],
  },
  tokens: [
    '--pu-key',
    '--pu-accent',
    '--pu-ground-panel',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-on-accent',
    '--pu-kind-*',
    '--pu-kind-group',
    '--pu-timeline-row',
    '--pu-timeline-sub',
    '--pu-duration-fast',
    '--pu-ease-out',
    '--pu-timeline-key-hit',
    '--pu-timeline-key-hover',
    '--pu-timeline-key-ring',
    '--pu-timeline-chosen-ring',
    '--pu-timeline-bar-inset',
    '--pu-timeline-bar-edge',
    '--pu-timeline-line',
  ],
  doDont: [
    { do: 'Let the shape follow the easing, from the model.', dont: 'Choose a key’s shape by hand or by the kind of layer.' },
    { do: 'Draw a key of your own row with parts.Key.', dont: 'Draw a key as a plain element: it would lose its drags, keys and name.' },
  ],
};
