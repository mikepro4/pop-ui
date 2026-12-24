import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Dial',
  family: 'values',
  release: '0.1',
  entry: '/react',
  exports: [
    'Dial',
    'DialProps',
    'NumberPadProps',
  ],
  purpose: 'One value at a time under a thumb: its name and number large, a ruler that slides under a still needle (8 px a step), finer as the finger slows or with a second finger down, a flick that runs on, steps of minus and plus, Reset, the key slot, and typing, on POP UI’s own number pad or in place.',
  anatomy: [
    { part: 'Head', measure: 'At least 44 px; the name 15 px weight 600 (the key colour when keyed) with `about` under it at 13 px in ink 3', note: 'With `onKey` or `keyed`, the key slot (44 × 44) at its far end, 8 px from the figure' },
    { part: 'Figure', measure: '28 px weight 600 (20 compact), tabular, right-aligned, at least 88 px wide, 44 px tall; the unit 13 px in ink 3', note: 'A press types; a double press resets' },
    { part: 'Ruler', measure: '52 px tall (44 in the compact scope, or with `compact`); the needle 2 px wide in the middle, still; ticks every 8 px (1 px, white 26%), a long tick every 40 px (1.5 px, 55%); past the range’s ends ticks at 8%; a 5 px dot at the reset value', note: 'Faded over the outer 18% of each side; the dot grows ×1.4 when the value is at it' },
    { part: 'Span', measure: 'The whole range drawn pixelsPerStep (8) × the number of steps long, held between 480 and 2,400 px' },
    { part: 'Track', measure: 'Optional: a CSS paint along the whole range in which the strokes are drawn (a hue’s ramp), so that a hand sees where it is going', note: 'The needle and the dot keep their own inks over it' },
    { part: 'Foot', measure: 'At least 44 px: minus and plus (44 each, 8 apart, filled), a 28 px chip (“Fine × 0.5”, × 0.2 or × 0.1) while fine, Reset (44 tall, 13 px weight 600) at the far right' },
    { part: 'Pad', measure: 'A modal sheet fitted to its content: the figure 28 px, a 13 px line of the range and what it was, keys in four rows (1 2 3 ⌫ · 4 5 6 − · 7 8 9 . · Reset 0 Done), each at least 48 px tall, 8 px apart; Done, two places wide, the one filled key, --pu-accent-fill under a white word' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// ValueEvents, ValueSpec: see useValue.
// Controlled, Keyed: see Value.

export const Dial: ((props: DialProps) => JSX.Element) & {
  Pad: (props: NumberPadProps) => JSX.Element;
};

export type DialProps = Omit<ValueSpec, 'value'> & Controlled<number> & ValueEvents<number> & {
  keyed?: Keyed;
  onKey?: () => void;
  /** Ruler length of one step; the whole range is held between 480 and 2,400 px. Default 8. */
  pixelsPerStep?: number;
  about?: ReactNode;
  /** Only the head and the ruler: what a sheet shows at its peek. */
  compact?: boolean;
  /** A press on the figure: POP UI's pad (default under touch) or the keyboard in place. */
  typing?: 'pad' | 'keyboard';
  /** A long press on the name or the figure, and a right click: the value's menu. */
  onMenu?: () => void;
  /** A CSS paint laid along the whole range, in which the ruler's strokes are drawn (a hue's ramp, grey to full
   *  strength): it shows where a turn leads before it is turned. */
  track?: string;
  /** Several values differ: the figure says Mixed until the first move, which starts from \`value\`. */
  mixed?: boolean;
  disabled?: boolean | string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type NumberPadProps = {
  open: boolean;
  label: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  /** As useValue takes them. The pad has no key for a unit, so none is typed on it. */
  units?: Readonly<Record<string, number>>;
  resetValue?: number;
  /** The figure kept; note says it was out of range and set to the end. */
  onDone: (value: number, note?: string) => void;
  onClose: () => void;
};`,
  example: `function Exposure() {
  const [stops, setStops] = useState(0);
  return <Dial label="Exposure" value={stops} min={-3} max={3} step={0.1} resetValue={0}
    onInput={setStops} onCancel={setStops} onCommit={(c) => setStops(c.value)} />;
}`,
  contract: [
    'A finger on the ruler: onInput each time the value changes. Lifted slowly, one commit (gesture “dial:n”). A finger or a pen lifted with speed (over 0.5 px/ms across the last 100 ms), the ruler runs on, slowing (velocity × 0.95 a frame at 60 frames a second) and stopping at the range’s ends, with one commit when it rests, under the same gesture. A mouse lets go where it stops, and so does a hand with a second finger down.',
    'A finger that lands while it runs stops it: the run commits where it stopped, and a new gesture begins. So does any other press, and any key but Esc, which cancels the run.',
    'Fine: a slow finger moves the scale finer, down to a fifth (the speed smoothed); a second finger held anywhere on the Dial makes it ten times finer; the chip says which. Lifting the second finger carries on normally from where it is.',
    'Minus and plus go to the next step (the next hundredth of the range when it has more than 200 steps). Each press is input; a run of presses commits once, 500 ms after the last, or at the next press or key on anything else.',
    'Reset, and a double press on the figure, commit resetValue once. The figure waits 330 ms before it types, because its double press resets.',
    'Typing: the pad takes a number, its sign and a point. With typing="keyboard", the default away from touch, the figure becomes a field that takes sums and units as Value does. Done or ↵ commits once; a figure out of range is set to the end and said by messages.outOfRange in the live region.',
    'A light tick (navigator.vibrate of 8 ms, where the browser has it) when the value crosses the reset value or reaches an end. At the reset value the dot grows as well.',
    'Esc during a drag, a run or a held arrow cancels: onCancel(from), nothing committed. pointercancel is a cancel.',
    'Never: a drag that starts in the outer 16 px of the screen (the system’s Back); the sheet scrolled by a drag on the ruler (touch-action: none); a commit per move.',
  ],
  states: [
    { state: 'rest', shows: 'The figure, the needle in ink 1 over the ruler, the dot at the reset value.' },
    { state: 'pressed', shows: 'The figure, minus, plus and Reset take the press fill (12%) at once; nothing scales under a thumb.' },
    { state: 'focus', shows: 'The ruler (the slider) carries an even 1.5 px accent ring; the figure, minus, plus and Reset each their own.' },
    { state: 'dragging', shows: 'The ruler follows the finger exactly; while fine, the chip “Fine × 0.1” (or × 0.5, × 0.2) in the foot, in the space beside plus, so nothing moves.' },
    { state: 'disabled', shows: 'At 40%, no gesture; the reason under the name.' },
    { state: 'mixed', shows: 'The figure says Mixed and the needle is at 30%, until the first move, which starts from the `value` given.' },
    { state: 'keyed', shows: 'The needle and the name in the key colour; the key slot filled.' },
    { state: 'between', shows: 'The name in the key colour; the key slot with its dot.' },
    { state: 'error', shows: 'A typed figure out of range: the pad’s line turns the danger colour and says where it will be set.' },
  ],
  keys: [
    { keys: '← →', does: 'One step down or up (the ruler has the keyboard).' },
    { keys: '↑ ↓', does: 'One step up or down.' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: 'PgUp', does: 'Ten steps up.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: 'Home', does: 'The minimum.' },
    { keys: 'End', does: 'The maximum.' },
    { keys: '↵', does: 'On the figure: type. In the field, or in the pad with none of its keys focused: keep. On any other button: press it.' },
    { keys: 'Space', does: 'On the figure, minus, plus, Reset or a key of the pad: press it.' },
    { keys: '0 … 9', does: 'In the pad: that figure.' },
    { keys: '. ,', does: 'In the pad: the point.' },
    { keys: '−', does: 'In the pad: turn the sign.' },
    { keys: '⌫', does: 'In the pad: take the last figure away.' },
    { keys: 'Esc', does: 'While typing: back to the value, the pad or the field closed; during a drag, a run or a held arrow: cancel.' },
    { keys: '⌘ Z', does: 'In the field, with something typed and not kept: drop it.' },
  ],
  pointer: [
    'A mouse or pen drags the ruler as a finger does (the Dial also stands in sheets at a desk); ⇧ ×10 and ⌥ ×0.1 apply to a mouse drag.',
    'Right click on the name or the figure: onMenu. Without it, inside a context-menu provider, the provider’s menu for a value.',
    'Wheel and pinch change nothing.',
  ],
  touch: [
    'It is the phone form: every target 44 px, 8 px apart.',
    'One finger on the ruler moves it; a second finger anywhere on the Dial is the fine finger (× 0.1), never a pinch.',
    'A long press (450 ms, under 8 px) on the name or the figure: as a right click.',
    'A double tap on the figure: Reset.',
    'A drag of the ruler never starts in the outer 16 px of the screen.',
  ],
  a11y: {
    role: 'The ruler is role slider (the APG Slider pattern); the figure, minus, plus and Reset are buttons.',
    name: 'The ruler by `label`; the figure “Glow: 0.64 seconds. Press to type, press twice to reset.”; minus and plus “Less glow by 0.01”, “More glow by 0.01”.',
    says: 'The ruler’s value text is the number with its unit in words, “0.64 seconds”, or “Mixed”. The fine chip, and a figure out of range, are said in polite live regions.',
    notes: [
      'Reduced motion: no run-on after a flick.',
      '`about`, and the reason it is off, describe the ruler.',
    ],
  },
  tokens: [
    '--pu-target',
    '--pu-gap',
    '--pu-edge',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-big',
    '--pu-type-field',
    '--pu-dial-step',
    '--pu-dial-ruler',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-key',
    '--pu-accent-soft',
    '--pu-press',
    '--pu-radius-control',
    '--pu-ground-sheet',
    '--pu-ease-out',
    '--pu-duration-close',
    '--pu-dial-long',
    '--pu-dial-x',
    '--pu-dial-reset',
    '--pu-dial-from',
  ],
  doDont: [
    { do: 'Keep the needle still and slide the scale under it.', dont: 'Move a knob to the finger: the finger hides the number it sets.' },
    { do: 'Commit once, when the ruler comes to rest.', dont: 'Commit every tick of a drag or a flick.' },
    { do: 'Show the fine chip in the empty space beside plus.', dont: 'Put anything between minus and plus, or move Reset when the chip appears.' },
    { do: 'Keep 8 px between minus, plus and anything else.', dont: 'Let two targets touch.' },
  ],
  size: 42205,
};
