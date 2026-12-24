import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Angle',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Angle',
    'AngleProps',
  ],
  purpose: 'A number of degrees: a small dial (a true circle with a needle) beside the number. Turning the dial turns the value, ⇧ holds it to 15° steps, and the number takes the keys, typed sums and units of every Value. For a turn, a gradient’s direction, a light’s angle.',
  anatomy: [
    { part: 'Dial', measure: '20 × 20 px (comfortable 24; touch 36), a true circle (corner-shape round): an even 1.5 px ring in ink 3 inside its edge', note: 'The arrow, kept while turned; touch-action none' },
    { part: 'Needle', measure: '7 × 2 px from the middle (8 comfortable, 13 touch), ink 1, radius 1; at 0° it points to the end side (right), turning clockwise as CSS rotate() does', note: 'zero="up" points it up at 0°, as CSS gradients count' },
    { part: 'Gap', measure: '6 px between the dial and the field (touch 8)' },
    { part: 'Field', measure: 'A Value field taking the rest of the width; the unit ° inside, 7 px from its end' },
    { part: 'Steps marks', measure: 'While ⇧ is held during a turn: four 1 px ticks at 0°, 90°, 180° and 270° just inside the ring, in ink 3' },
  ],
  api: `import type { JSX, Ref } from 'react';
// ValueEvents, ValueSpec: see useValue.
// Controlled, Keyed: see Value.

export function Angle(props: AngleProps): JSX.Element;

export type AngleProps = Omit<ValueSpec, 'value' | 'unit' | 'min' | 'max' | 'step'> & Controlled<number> & ValueEvents<number> & {
  /** signed: −180° to 180° (the default); full: 0° to 360°; free: any number of turns, written as they are (450°). */
  range?: 'signed' | 'full' | 'free';
  /** Default 1. */
  step?: number;
  /** The steps ⇧ holds the dial to, and ⇧ with an arrow moves by. Default 15. */
  snap?: number;
  /** Where 0° points: the right (the default, as CSS rotate) or up (as CSS gradients). */
  zero?: 'end' | 'up';
  keyed?: Keyed;
  mixed?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
  disabled?: boolean | string;
  error?: string;
  loading?: boolean;
  /** Adds a hidden input to a form. */
  name?: string;
  id?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function TurnRow() {
  const [turn, setTurn] = useState(0);
  return (
    <ValueRow.Custom label="Turn" onReset={() => setTurn(0)}>
      <Angle label="Turn" range="free" value={turn} resetValue={0}
        onInput={setTurn} onCancel={setTurn}
        onCommit={(c) => setTurn(c.value)} />
    </ValueRow.Custom>
  );
}`,
  contract: [
    'Everything of Value’s contract holds for the field: scrub by nothing (there is no letter in it, and the dial does that work), keys, typed sums, units (°, deg, rad and turn are turned into degrees: “0.25turn” is 90), Esc, one commit per gesture.',
    'The dial turns relatively: the value changes by how far the pointer’s angle about the dial’s middle has turned since the press (atan2, unwrapped across ±180° so a full circle of the hand is 360°). A press without travel changes nothing; nothing jumps to the press. 3 px of slop (8 for a finger) before the turn starts.',
    'The further the pointer is from the dial, the finer the turn feels, because the same angle is a longer path: no other fine mode is needed; ⌥ during a turn still moves a tenth.',
    '⇧ during a turn holds the value to multiples of snap (15° by default), read on every move. ⇧ with an arrow, on the dial or in the field, moves to the next multiple of snap and not by ten steps, so the keys and the dial agree. With snap at 0 a turn with ⇧ is free and the arrows move ten steps.',
    'range signed wraps: turned past 180° the value continues from −180°; full wraps at 360°; free never wraps and counts turns (a commit of 450° stays 450°). A typed value outside a wrapping range is brought into it (“370” becomes 10 in full).',
    'onInput on every move of a turn; onCommit({ value, from, gesture: "drag:n", label }) once on release; Esc or a lost pointer during a turn calls onCancel(from). A turn that ends where it began commits nothing.',
    'The needle is drawn by a CSS transform written to the element during the turn, outside React; React hears the start and the end.',
    'Never: a dial that is a squircle (the dial is a true circle); a needle that eases while turned; a jump to the press; a size prop.',
  ],
  states: [
    { state: 'rest', shows: 'The ring in ink 3, the needle in ink 1, the field at rest.' },
    { state: 'hover', shows: 'Over the dial: its ring in ink 2 and the well behind it one step up in 140 ms; the arrow.' },
    { state: 'pressed', shows: 'The dial’s ring in ink 1 while pressed and still; nothing scales (it would move the middle the turn is measured about).' },
    { state: 'focus', shows: 'The dial (a slider of its own) or the field shows an even 1.5 px accent ring; the dial’s ring is inside its circle, round.' },
    { state: 'dragging', shows: 'The needle follows the hand exactly, the arrow kept, the field’s number following; with ⇧ the four step marks show.' },
    { state: 'disabled', shows: 'Dial and field at 40%, no turn; the reason on rest and as the description.' },
    { state: 'mixed', shows: 'The needle hidden, the field says Mixed; a turn starts from the `value` given.' },
    { state: 'keyed', shows: 'A key here: the ring and the needle in the key colour.' },
    { state: 'between', shows: 'Keys elsewhere: the field’s well tinted with the key colour at 16%, the needle in the key colour.' },
    { state: 'error', shows: 'The field’s even 1 px danger ring; the reason on rest (desk) or as a 13 px caption (touch).' },
    { state: 'loading', shows: 'The dial and the field as wells of their size with nothing in them, not focusable.' },
  ],
  keys: [
    { keys: '← →', does: 'On the dial: one step down or up (anticlockwise or clockwise), with ⇧ and ⌥ as below. In the field the caret moves.' },
    { keys: '↑ ↓', does: 'One step up or down (dial or field).' },
    { keys: '⇧ ↑ ↓', does: 'To the next multiple of snap (15°) up or down.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: 'PgUp', does: 'Ten steps up (dial or field).' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: 'Home', does: 'On the dial: the range’s least (−180° or 0°); nothing in free.' },
    { keys: 'End', does: 'On the dial: the range’s most.' },
    { keys: '↵', does: 'In the field: keep what was typed, the number selected.' },
    { keys: '⇥', does: 'From the dial to the field; from the field, keep what was typed and go on.' },
    { keys: 'Esc', does: 'During a turn, or while an arrow is held: put the value back. In the field: put it back and leave.' },
    { keys: '⌘ Z', does: 'In the field, with something typed and not kept: drop it. Otherwise it passes on to your history.' },
    { keys: '⇧ F10', does: 'The value’s menu; in a row, the row’s.' },
  ],
  pointer: [
    'Press the dial and move round it: the value turns by the angle the pointer turns about the middle; ⇧ holds 15° steps; ⌥ a tenth.',
    'Double-click the dial: back to resetValue, one commit.',
    'The field: press it and type. Nothing scrubs in it; the reset is the dial’s, or the menu’s.',
    'Right click: in a row the row’s menu; alone the value’s own (Reset to default, Copy the value, Paste the value). Only on a number being typed in, with no context-menu provider round it, is the menu the browser’s.',
    'Wheel and pinch change nothing.',
  ],
  touch: [
    'In a row under the touch scope, a tap opens the Dial in degrees: unit °, a step every 8 px, a long tick every 15°, the reset dot at resetValue; minus and plus move one step.',
    'Used alone under touch the dial is 36 px with a 44 px target, 8 px from the field; a turn needs 8 px of travel.',
    'A long press: the value’s menu as a sheet of lines.',
  ],
  a11y: {
    role: 'The dial is a slider (the APG Slider pattern, aria-orientation absent); the field a spinbutton, as Value.',
    name: 'Both from `label`; the field is “Turn” and the dial “Turn, dial” (`numbers.dialOf` in the messages). In a row the row’s name names the field.',
    says: 'The dial’s value text is the number with its unit in words, “45 degrees”. It is held while the dial is turned and set once at release; a step by the keys sets it at once. In a row under a finger there is one button, “Turn: 45 degrees”, that opens the Dial.',
    notes: [
      'Two tab stops: the dial, then the field. The dial’s keys equal its gestures.',
      'The needle never eases, and the step marks come and go without a fade.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-key',
    '--pu-key-soft',
    '--pu-focus-ring',
    '--pu-radius-round',
    '--pu-duration-fast',
    '--pu-angle-dial',
    '--pu-angle-gap',
    '--pu-angle-needle',
  ],
  doDont: [
    { do: 'Use Angle for degrees: a turn, a direction, an angle of light.', dont: 'Show degrees in a plain field with no dial, or as a track from −180 to 180.' },
    { do: 'Let range free count turns for a thing that can turn more than once.', dont: 'Wrap a layer’s turn of 450° to 90°: the animation between keys would turn the short way.' },
    { do: 'Keep the dial a true circle of even ring.', dont: 'Let the superellipse corners draw the dial as a squircle.' },
  ],
  size: 45766,
};
