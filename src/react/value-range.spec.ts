import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ValueRange',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'ValueRange',
    'ValueRangeProps',
  ],
  purpose: 'From and to on one track: two ends to drag, the span between them to move both, a paint behind the track when the range is cut from something (black to white, a ramp of hues). One value of two numbers, one commit per gesture.',
  anatomy: [
    { part: 'Track', measure: '--pu-control-sm tall (24 compact, 32 comfortable; 44 touch, as its targets); a 4 px groove across the middle, radius 2, the well’s hover (7.5%) or the given paint', note: 'The groove runs 10 px past each end so an end at the minimum sits inside the control' },
    { part: 'Span', measure: 'The groove between the ends in ink 2 (with a paint: an even 1 px ring of ink 1 round it instead, so the paint shows)' },
    { part: 'Ends', measure: '20 × 20 px targets (touch 44), each a 10 px true circle (touch 16) of ink 1, white over a paint, with a 1.5 px ring of black at 60%, so it reads on any paint' },
    { part: 'Read-out', measure: 'While an end is dragged, its value, and while the span is, both, in an 11 px tag 6 px above it, tabular, on the raised ground' },
  ],
  api: `import type { JSX, Ref } from 'react';
// ValueEvents, ValueSpec: see useValue.
// Controlled, Keyed: see Value.

export function ValueRange(props: ValueRangeProps): JSX.Element;

export type ValueRangeProps = Omit<ValueSpec, 'value' | 'resetValue' | 'min' | 'max'> & Controlled<readonly [number, number]> & ValueEvents<readonly [number, number]> & {
  min: number;
  max: number;
  /** What a double-click on the track and the menu return both ends to. NaN: there is nothing to go back to, and Reset is off. */
  resetValue: readonly [number, number];
  /** The least distance between the ends. Default 0. */
  gap?: number;
  /** The span between the ends drags both. Default true. */
  moveSpan?: boolean;
  /** A CSS paint along the whole track: the range is cut from it. */
  track?: string;
  /** The ends' names. Default from the messages: "From", "To". */
  names?: readonly [string, string];
  keyed?: Keyed;
  mixed?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
  disabled?: boolean | string;
  error?: string;
  loading?: boolean;
  /** Adds two hidden inputs of this name to a form, from then to. */
  name?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function LevelsRow() {
  const [levels, setLevels] = useState<readonly [number, number]>([0.1, 0.9]);
  return (
    <ValueRow.Custom label="Levels" onReset={() => setLevels([0, 1])}>
      <ValueRange label="Levels" min={0} max={1} step={0.01} resetValue={[0, 1]} value={levels}
        track="linear-gradient(90deg, #000, #fff)"
        onInput={setLevels} onCancel={setLevels} onCommit={(c) => setLevels(c.value)} />
    </ValueRow.Custom>
  );
}`,
  contract: [
    'The value is [from, to] with min ≤ from ≤ to − gap ≤ max. Every onInput and onCommit carries both numbers.',
    'An end drags relatively: it moves by the travel’s share of the track’s width times the range, from where it was (nothing jumps to the press); 3 px of slop (8 for a finger); ⇧ keeps the way it has gone and holds the value to every tenth step, ⌥ makes the drag ten times finer. A dragged end stops at the other end less the gap; it never passes it.',
    'The span (moveSpan) drags both ends together, keeping their distance, held inside min and max.',
    'A press on the bare track outside the span moves nothing; a double-click on it, or on the span, resets both ends to resetValue as one commit. A double-click on an end resets that end alone.',
    'One commit per gesture ({ value, from, gesture: "drag:n", label }); Esc or a lost pointer during a drag calls onCancel(from). Each key press is input and one commit on key up (a held key is one commit).',
    'Positions are written to the ends and the span by style during a drag, outside React.',
    'Never: ends that cross; an end that jumps to the press.',
  ],
  states: [
    { state: 'rest', shows: 'The groove, the span in ink 2, the two ends in ink 1.' },
    { state: 'hover', shows: 'The end under the pointer grows its ring to 2 px; over the span, the arrow, kept while the span is moved.' },
    { state: 'pressed', shows: 'As under the pointer; nothing scales.' },
    { state: 'focus', shows: 'The focused end carries the focus ring, 1.5 px of the full accent, round its circle (round, even).' },
    { state: 'dragging', shows: 'The end or the span follows the pointer exactly; the read-out above the moving end, or over the middle of the span.' },
    { state: 'disabled', shows: 'At 40%, no drag; the reason on rest.' },
    { state: 'mixed', shows: 'No span and no ends: the word Mixed in the middle. An end shows under the pointer or with the keyboard on it, and a drag starts from the `value` given.' },
    { state: 'keyed', shows: 'Both ends ringed in the key colour.' },
    { state: 'between', shows: 'The groove tinted with the key colour at 16%.' },
    { state: 'error', shows: 'An even 1 px danger ring round the whole control; the reason on rest.' },
    { state: 'loading', shows: 'An empty well of the control’s size, not focusable.' },
  ],
  keys: [
    { keys: '← →', does: 'The focused end one step down or up (stopping at the other end).' },
    { keys: '↑ ↓', does: 'The same.' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: 'PgUp', does: 'Ten steps up.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: 'Home', does: 'The focused end to its least (the minimum, or the other end plus the gap).' },
    { keys: 'End', does: 'The focused end to its most.' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: put both ends back.' },
    { keys: '⇥', does: 'From the first end to the second, then on.' },
    { keys: 'K', does: 'In a row that takes keys: add or remove its keyframe, with an end focused.' },
    { keys: '⇧ F10', does: 'Its menu (Reset to default); in a row, the row’s.' },
  ],
  pointer: [
    'Drag an end: it moves from where it was; ⇧ holds it to every tenth step, ⌥ is ten times finer.',
    'Drag the span: both ends move, their distance kept.',
    'Double-click an end: that end to its reset; double-click the span or the bare track: both.',
    'Right click: its menu (Reset to default); in a row, the row’s; never the browser’s.',
    'Wheel and pinch change nothing.',
  ],
  touch: [
    'Two Dials: in a row, a tap opens a sheet fitted to its content with the track drawn whole at the top and a Dial for From and one for To under it; each Dial’s commit is a commit of the pair.',
    'Used alone under touch, the ends are 44 px targets; when the two ends are nearer than 44 px, the end a finger lands on is the one whose side of the middle it lands on.',
  ],
  a11y: {
    role: 'A group named by `label` holding two sliders (the APG multi-thumb Slider pattern).',
    name: 'Each end: “Levels, from” and “Levels, to” (names, from messages).',
    says: 'Each end’s value text is its number with its unit in words; each end’s aria-valuemin and aria-valuemax are the bounds the other end leaves it, so its limits are said.',
    notes: [
      'Two tab stops, from then to.',
      'Over a paint the ends are white in a dark ring in both themes, so they show on light and dark alike.',
      'The read-out comes and goes without a fade, and is not read: the end it stands over says the number.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-accent',
    '--pu-key',
    '--pu-key-soft',
    '--pu-danger',
    '--pu-ground-raised',
    '--pu-type-sm',
    '--pu-radius-round',
    '--pu-range-groove',
    '--pu-range-end',
    '--pu-range-hit',
  ],
  doDont: [
    { do: 'Use it for a from and a to of one thing: levels, a span of time, a band of hues.', dont: 'Use two Value tracks that can cross each other.' },
    { do: 'Give the track the paint it is cut from.', dont: 'Leave a range of hues on a grey groove.' },
  ],
  size: 44710,
};
