import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Value',
  family: 'values',
  release: '0.0',
  entry: '/draft',
  exports: [
    'Value',
    'ValueState',
    'Keyed',
    'Controlled',
    'RenderProp',
    'ValueProps',
  ],
  purpose: 'A number, drawn as a field (exact or unbounded: the letter or icon inside it scrubs it) or as a track (a bounded amount: drag anywhere along it). One core for both looks: the same keys, typed sums, units, mixed, error and loading, and one commit per gesture.',
  anatomy: [
    { part: 'Field', measure: '24 px tall (compact), 32 (comfortable), 44 alone or 36 inside a 52 px row (touch); the width its container gives', note: 'Radius 7 px as a superellipse (compact); a well of white at 4.5%, 7.5% under the pointer' },
    { part: 'Prefix (letter or icon)', measure: '22 × 24 px (touch 32 × 44); a letter at 11 px weight 500 in ink 3, an icon at 12 px', note: 'The scrub handle: cursor ew-resize, touch-action none' },
    { part: 'Number', measure: '12 px weight 500, tabular figures, ink 1; 7 px from the edge (0 after a prefix); 16 px in the input under touch', note: 'Left in a field, right in a track' },
    { part: 'Unit', measure: '11 px in ink 3, 7 px from the right edge; 13 px under touch', note: 'Never part of the typed text; hidden when mixed' },
    { part: 'Track fill', measure: 'The full height, white at 10%, from the origin to the value', note: 'The origin is the minimum, or zero when the range crosses it. No knob' },
    { part: 'Focus ring', measure: 'An even 1.5 px ring of the accent inside the edge, all round' },
    { part: 'Error ring', measure: 'An even 1 px ring of the danger colour inside the edge, all round' },
  ],
  api: `import type { HTMLAttributes, JSX, ReactElement, ReactNode, Ref } from 'react';
// ValueEvents, ValueSpec: see useValue.

/** A number: a field, or a track. One commit per gesture; Esc commits nothing. */
export function Value(props: ValueProps): JSX.Element;

/** The states. What the value is stands on the element as data-state (hover, pressed and focus are the stylesheet's to
 *  know); never invented by a consumer. */
export type ValueState = 'rest' | 'hover' | 'pressed' | 'focus' | 'dragging' | 'scrubbing' | 'disabled' | 'mixed' | 'keyed' | 'between' | 'overridden' | 'linked' | 'error' | 'loading';

/** The key slot: no keys, keys elsewhere (the value is animated between them), a key at the playhead. */
export type Keyed = 'none' | 'some' | 'here';

/** Controlled first: value, or defaultValue for the uncontrolled form (what React means by it). Never both. */
export type Controlled<T> = {
  value: T;
  defaultValue?: undefined;
} | {
  value?: undefined;
  defaultValue: T;
};

/** Replaces the element a part draws (render={<a href="…" />}), or draws it from props and state. No asChild. */
export type RenderProp<S> = ReactElement | ((props: HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement>;
}, state: S) => ReactElement);

export type ValueProps = Omit<ValueSpec, 'value'> & Controlled<number> & ValueEvents<number> & {
  /** field: exact or unbounded (the default). track: a bounded amount; needs min and max. */
  look?: 'field' | 'track';
  /** A letter or an icon inside the field, before the number; it scrubs. */
  prefix?: ReactNode;
  /** 'some' tints the well with the key colour (the value is animated between keys). */
  keyed?: Keyed;
  mixed?: boolean;
  /** true, or the reason as words (then it stays focusable, aria-disabled, the reason shown on rest). */
  disabled?: boolean | string;
  /** The reason the value is wrong; draws the error ring. */
  error?: string;
  loading?: boolean;
  /** Adds a hidden input to a form. */
  name?: string;
  id?: string;
  /** Pixels of scrub for one step. Default 2. */
  pixelsPerStep?: number;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function Opacity() {
  const [percent, setPercent] = useState(100);
  return <Value label="Opacity" prefix="O" unit="%" value={percent} min={0} max={100} step={1} resetValue={100} onInput={setPercent} onCancel={setPercent} onCommit={(c) => setPercent(c.value)} />;
}`,
  contract: [
    'A gesture is one of: a scrub on the prefix (press, 3 px of travel, release); a drag on the track; one press of an arrow key, or a held key’s repeats together, and other arrows pressed meanwhile with them; a focus session of typing (from focus to ↵, ⇥ or leaving the field); a reset (double-click); a line of the menu.',
    'onInput(value, gesture) on every move of a gesture; onCommit({ value, from, gesture, label }) exactly once when it ends, `from` being the value when it began. A gesture that ends where it began commits nothing: no empty undo steps.',
    'The gesture id is its kind and a counter: "scrub:12", "drag:13", "key:14", "type:15", "reset:16", "menu:17". The label is the value’s label; for a reset it is messages.reset(label).',
    'Esc during a scrub or a drag calls onCancel(from, gesture), puts the shown number back and commits nothing. Esc while typing drops the text, calls onCancel if any input was sent, and leaves the field.',
    'In a focused field, ↑ and ↓ are input of the typing gesture (the picture follows); ↵, ⇥ or leaving the field commits once. On a track (no text) each press is its own gesture; a held key’s repeats are input and one commit when the last key is let go.',
    'A number is clamped to min and max and rounded to `precision` (default: the step’s decimals plus one, so ⌥ ×0.1 moves it). A typed number is not snapped to the step.',
    'Typed text is worked out: a number (“12”, “-3,5”, “.5”); a sum (“100/4”, “(1080-96)/2”, “1920 x 0.5”); a change to what is there (“+10”, “*2”, “/3”, “--10” takes ten away); a share (“50%” is half of what is there, 50 in a field counted in %, 0.5 in a field from 0 to 1); and a unit turned into the field’s own (“500ms” in a field of seconds is 0.5) by `units` and a built-in table (s and ms; °, deg, rad and turn; px). Text that is none of these changes nothing and says messages.notANumber in the live region.',
    'Mixed shows messages.mixed and no number or fill. The first input of any gesture is reported even when it equals `value`, and a number typed, pasted or reset to that equals it is committed, since it is new to the others; `from` is the `value` passed in, and a consumer holding several values keeps their own befores.',
    'While a gesture goes on, the shown number and the fill are written to the elements by ref, outside React; React hears the start and the end. Whether onInput re-renders anything is the consumer’s choice.',
    'Uncontrolled (defaultValue): the component keeps the committed number itself and still calls onCommit; onInput still fires.',
    'disabled={true}: no gesture starts and the input is natively disabled. disabled="a reason": focusable, aria-disabled, no gesture, the reason on rest and in the description.',
    'loading: the control is an empty well, not focusable, aria-busy; nothing can change it.',
    'Never: eases the number while it is dragged; widens the field or moves the unit as digits change; opens the browser’s menu over a number at rest; changes on a wheel (a panel scrolled past it keeps its values); takes a size prop (the density scope decides).',
  ],
  states: [
    { state: 'rest', shows: 'The well at 4.5% white, the number in ink 1, unit and prefix in ink 3.' },
    { state: 'hover', shows: 'The well one step up (7.5%) in 140 ms; the cursor ew-resize over the prefix and the track.' },
    { state: 'pressed', shows: 'A track gives to 0.97 in 90 ms while pressed and still; a field does not scale (its text would move under the caret).' },
    { state: 'focus', shows: 'An even 1.5 px ring of the accent inside the edge; the well at 7.5%; in a field the number selected.' },
    { state: 'dragging', shows: 'A track while dragged: the well held at 7.5%, the fill and the number following the pointer at once, no easing.' },
    { state: 'scrubbing', shows: 'A field scrubbed by its prefix: as dragging, the prefix in ink 1; the row’s name turns the accent (ValueRow).' },
    { state: 'disabled', shows: 'The whole control at 40% opacity, no hover; the reason in the tooltip and the description when one is given.' },
    { state: 'mixed', shows: 'The word Mixed in ink 3, centred in a track, as the placeholder of a field; no fill, no unit.' },
    { state: 'keyed', shows: 'A key here: the control is drawn as at rest (the value is exact at this moment); the row’s name and diamond say it.' },
    { state: 'between', shows: 'Animated between keys: the well tinted with the key colour at 16%; the number is the value at the playhead.' },
    { state: 'error', shows: 'An even 1 px ring of the danger colour; the reason on rest (desk) or as a 13 px caption under it (touch).' },
    { state: 'loading', shows: 'The control replaced by a well of its own size that breathes once, in 1.6 s (not under reduced motion); never a spinner.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'One step up or down. In a focused field: input of the typing gesture. On a track: one gesture per press.' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: '← →', does: 'On a track: a step down or up, as ↓ ↑. In a field: the caret moves.' },
    { keys: 'PgUp', does: 'Ten steps up, in a field as on a track.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: 'Home', does: 'On a track: the minimum. In a field: the caret to the start.' },
    { keys: 'End', does: 'On a track: the maximum. In a field: the caret to the end.' },
    { keys: '↵', does: 'Keep what was typed: one commit; the field stays focused with the number selected.' },
    { keys: '⇥', does: 'Keep what was typed and go to the next control (⇧ ⇥ the one before).' },
    { keys: 'Esc', does: 'Put the value back and leave the field; during a scrub or a drag, or while an arrow is held on a track, cancel it.' },
    { keys: '⌘ Z', does: 'While typing with input not yet kept: drop the input and stay in the field. Otherwise it passes on to the consumer’s history.' },
    { keys: '⇧ F10', does: 'The value’s menu (Reset to default, Copy the value, Paste the value); inside a ValueRow, the row’s. From a number being typed in, inside a context-menu provider, the field’s lines (Cut, Copy, Paste, Select all) come first.' },
  ],
  pointer: [
    'Press the prefix and drag sideways: a scrub of 1 step per 2 px, measured in the element’s own CSS pixels (the travel divided by the scale it is shown at), ⇧ ×10 and ⌥ ×0.1 read on every move; nothing happens in the first 3 px.',
    'A press on the prefix that does not travel focuses the input with the number selected, ready to type over.',
    'Track: press anywhere and drag sideways: the value moves by the travel’s share of the track’s width times the range (relative: nothing jumps to where the press landed). ⇧ keeps the way it has gone and holds the value to every tenth step, ⌥ makes the drag ten times finer.',
    'Double-click the prefix or the track: back to resetValue as one commit.',
    'The pointer is captured for the gesture (setPointerCapture); a lost capture or pointercancel is a cancel.',
    'Right click: the value’s menu (Reset to default, Copy the value, Paste the value); inside a ValueRow, the row’s. On a number being typed in it is the text’s: Cut, Copy, Paste and Select all and then the value’s lines inside a context-menu provider, the browser’s own menu outside one.',
    'Wheel and pinch change nothing.',
  ],
  touch: [
    'Its form on a phone is the Dial. Inside a ValueRow under the touch scope a tap opens the Dial in a sheet; a Value used alone stays a field 44 px tall with 16 px type (no zoom on focus) and inputmode decimal.',
    'The prefix scrubs under a finger too, with 8 px of slop; a track drags sideways, and travel that is first vertical is left to the scroll (touch-action: pan-y on the track, none on the prefix).',
    'A long press (450 ms, under 8 px): the value’s or the row’s menu as a sheet of lines. On a number being typed in, with no provider, it is the system’s.',
    'A double tap on a track: reset, one commit.',
    'No information needs hover: an error’s reason is a caption under the control; a disabled control’s reason likewise.',
  ],
  a11y: {
    role: 'Field: a text input with role spinbutton (the APG Spinbutton pattern). Track: role slider (the APG Slider pattern).',
    name: 'From `label` by aria-label; inside a ValueRow, aria-labelledby the row’s visible name.',
    says: 'aria-valuetext is the number with its unit in words, “0.64 seconds” (messages.units: s → seconds, px → pixels, ° → degrees, % → percent), or “Mixed”. A reset, and a typed text that is not a number, are said in a polite live region.',
    notes: [
      'aria-valuemin and aria-valuemax when given; aria-invalid with the reason in aria-describedby; aria-busy while loading.',
      'One tab stop per Value: the input or the track. The prefix is not focusable (the keys do what it does).',
      'Reduced motion: the loading well does not breathe and a pressed track does not give.',
      'The track’s fill is never the only sign: the number is written over it.',
      'Forced colours: the well has an edge of CanvasText, the fill and the focus ring are Highlight.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-well',
    '--pu-well-hover',
    '--pu-fill-track',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-focus-ring',
    '--pu-danger',
    '--pu-key-soft',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-field',
    '--pu-font-sans',
    '--pu-value-prefix',
    '--pu-value-pad',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-ease-colour',
    '--pu-value-height',
  ],
  doDont: [
    { do: 'Choose the look by the kind of value: a field for exact or unbounded numbers (a width, a place), a track for a bounded amount (a strength, an opacity).', dont: 'Choose it by how many steps the range has.' },
    { do: 'Keep the number where it stands while it changes: tabular figures, the unit in its own box after it.', dont: 'Let the field widen or the unit jump as digits are added: nothing moves under the pointer.' },
    { do: 'Show focus and error as an even ring all round the rounded field.', dont: 'Draw an underline or a bar along one edge of the field: the line bends round the corner.' },
    { do: 'Draw an icon in the prefix at its drawn size (12 px in the compact scope).', dont: 'Squeeze an icon to fit the 22 px prefix.' },
    { do: 'Store, undo and send on onCommit; draw and show others a ghost on onInput.', dont: 'Write history or call a server on onInput.' },
  ],
  size: 37530,
};
