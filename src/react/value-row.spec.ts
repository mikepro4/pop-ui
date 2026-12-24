import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ValueRow',
  family: 'values',
  release: '0.0',
  entry: '/draft',
  exports: [
    'ValueRow',
    'RowParts',
    'ValueRowProps',
    'CustomRowProps',
  ],
  purpose: 'One row for every value: its name (which scrubs, resets on a double-click and opens the value’s menu on a right click), a chain when it follows a variable, its control, and the key slot. One anatomy for every value an editor shows, at a desk and under a thumb.',
  anatomy: [
    { part: 'Row', measure: 'At least 24 px tall (touch 52); columns name · control · key slot with 4 px between (touch 8); 4 px in from the panel’s inset (touch 16)', note: 'Rows 4 px apart' },
    { part: 'Name', measure: '76 px; 96 px once the container is 320 px or wider (a container query); 12 px in ink 2 (touch: 15 px, weight 600, on one line with the value when a tap opens the Dial, else on its own line over the control)', note: 'Cut with an ellipsis; the whole name in its tooltip and accessible name' },
    { part: 'Link', measure: '20 × 20 px after the name, a chain icon of 12 px in the accent; only when linked', note: 'Touch: the chain is 16 px' },
    { part: 'Control', measure: 'The rest of the row (minmax(0, 1fr)); a Value field or track by default; two controls of a pair 4 px apart', note: 'Touch: the value written on the right at 15 px, tabular, the unit 13 px in ink 3' },
    { part: 'Key slot', measure: '20 × 20 px, radius 5, the diamond 12 px (touch 44 × 44, the diamond 16 px)', note: 'Its column is kept on every row, used or not' },
    { part: 'Stacked', measure: 'Name and key slot on the first line, the control alone on the second, 4 px between', note: 'For a control that needs the panel’s width' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Keyed, ValueProps: see Value.
// MenuEntry: see Menu.

export const ValueRow: ((props: ValueRowProps) => JSX.Element) & {
  Custom: (props: CustomRowProps) => JSX.Element;
};

/** What every row has, whatever its control. */
export type RowParts = {
  label: string;
  /** Its sentence: on a rest on the name at a desk, under the name under a finger, and in the control's description. */
  about?: string;
  keyed?: Keyed;
  /** The slot's press, and K with the pointer over the row or the keyboard on its track. */
  onKey?: () => void;
  /** The name of the variable it follows: a chain after the name. */
  linked?: string;
  /** Not its reset value: the name in ink 1. Default: value !== resetValue, where there is one. */
  changed?: boolean;
  /** Its right-click menu; a default is given; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  /** The control on its own line under the name. */
  stacked?: boolean;
  disabled?: boolean | string;
};

export type ValueRowProps = ValueProps & Omit<RowParts, 'label' | 'keyed' | 'disabled'> & {
  /** Under the touch scope a tap on the row (but its key slot) opens the Dial in a sheet. Default true. */
  dial?: boolean;
};

/** The same housing for a control that is not a number (a choice, a select, a colour). */
export type CustomRowProps = RowParts & {
  onReset?: () => void;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function GlowRows() {
  const [glow, setGlow] = useState(0.4);
  const [keyed, setKeyed] = useState(false);
  const [blend, setBlend] = useState<'normal' | 'screen'>('normal');
  const history = useHistory({ keys: true });
  return (
    <>
      <ValueRow label="Glow" about="How much light spills round the forms." look="track"
        value={glow} min={0} max={2} step={0.01} resetValue={0}
        keyed={keyed ? 'here' : 'none'} onKey={() => setKeyed(!keyed)}
        onInput={setGlow} onCancel={setGlow}
        onCommit={(c) => { setGlow(c.value); history.record(c, setGlow); }} />
      <ValueRow.Custom label="Blend" onReset={() => setBlend('normal')}>
        <Segmented label="Blend" value={blend} onCommit={(c) => setBlend(c.value)}
          options={[{ value: 'normal', label: 'Normal' }, { value: 'screen', label: 'Screen' }]} />
      </ValueRow.Custom>
    </>
  );
}`,
  contract: [
    'Everything of Value’s contract holds unchanged. A scrub on the name is the same gesture as a scrub on the prefix; a double-click on the name is the reset.',
    'The default menu, when `menu` is not given: Reset to default; Add a keyframe or Delete the keyframe (with K, when onKey is given); a separator; Copy the value; Paste the value (the number as text through the clipboard, worked out as typed text). `linked` adds no line: a line that takes the link off is yours, in `menu`. A Custom row has the first two alone.',
    'menu={false}: the row draws no menu of its own and still prevents the browser’s; with a ContextMenuProvider above it, the registry answers for data-menu="value".',
    'The row never decides the key state: `keyed` comes in, onKey goes out. Pressing the slot and pressing K are the same call.',
    'K keys the value under the pointer, or the one whose track, or whose control in a Custom row, has the keyboard. In a focused text field K types the letter.',
    'Under the touch scope with `dial` (the default), a tap anywhere on the row but the key slot opens the Dial in a modal Sheet fitted to its content, holding the same value; the Dial’s inputs, commits and cancels are the row’s own (one onCommit per gesture).',
    'ValueRow.Custom scrubs nothing; a double-click on its name calls onReset as the consumer’s one step; the control inside keeps its own contract.',
    'Never: a second button on the row (reset is the double-click; the rest is in the menu); a name whose width changes from row to row; anything appearing between the name and the control; a line along the row’s left edge to say chosen or keyed.',
  ],
  states: [
    { state: 'rest', shows: 'The name in ink 2, the control at rest, the key slot empty (at a desk the empty diamond shows only on hover or focus; its column is kept).' },
    { state: 'hover', shows: 'Over the row the empty diamond appears in ink 3; over the control its fill goes one step up in 140 ms.' },
    { state: 'pressed', shows: 'A track gives to 0.97 in 90 ms; the name never moves.' },
    { state: 'focus', shows: 'The control’s 1.5 px accent ring; the empty diamond shows.' },
    { state: 'dragging', shows: 'The control held at hover, the number in ink 1, the picture following at once.' },
    { state: 'scrubbing', shows: 'The name in the accent while it is scrubbed, the cursor ew-resize; Esc goes back.' },
    { state: 'disabled', shows: 'The name in the disabled ink (30%), the control at 40%; the reason in the name’s tooltip and the control’s description, and under a finger in words on the row.' },
    { state: 'mixed', shows: 'Mixed in the control in ink 3; the name as at rest.' },
    { state: 'keyed', shows: 'A key here: the diamond filled in the key colour; the name in the key colour.' },
    { state: 'between', shows: 'Keys elsewhere: a diamond with a dot in the key colour, the name in the key colour, the control’s well tinted 16% with the key colour.' },
    { state: 'overridden', shows: 'Not its reset value: the name in ink 1 (keyed, the key colour stays); a double-click on it returns it.' },
    { state: 'linked', shows: 'A chain after the name in the accent; its tooltip says messages.linkedTo(name).' },
    { state: 'error', shows: 'An even 1 px danger ring round the control; the reason on rest and in the description. Under a finger, where a tap opens the Dial, no ring: the reason in the danger colour under the name.' },
    { state: 'loading', shows: 'The control as an empty well of its own size; the name stays.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'From the control: one step (Value’s rules).' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: 'PgUp', does: 'Ten steps up.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: '← →', does: 'On a track: a step down or up.' },
    { keys: 'Home', does: 'On a track: the minimum.' },
    { keys: 'End', does: 'On a track: the maximum.' },
    { keys: '↵', does: 'Keep what was typed. On the value of a row under a finger: open the Dial.' },
    { keys: '⇥', does: 'Keep, and go to the next row’s control; the key slot is the next stop after its control.' },
    { keys: 'Esc', does: 'Put the value back, leave the field; during a scrub, cancel it.' },
    { keys: '⌘ Z', does: 'With something typed and not kept: drop it. Otherwise it passes on to your history.' },
    { keys: 'K', does: 'Add or remove a keyframe of this value (calls onKey): with the pointer over the row, or the keyboard on its track or on a Custom row’s control; never in text being typed.' },
    { keys: '⇧ F10', does: 'The value’s menu, opened at its control.' },
  ],
  pointer: [
    'Press the name and drag sideways to scrub (1 step per 2 px, ⇧ ×10, ⌥ ×0.1, 3 px of slop); the cursor ew-resize; the name in the accent.',
    'Double-click the name: back to resetValue, one commit.',
    'Right click anywhere on the row: its menu at the pointer; on the diamond, the diamond’s own menu. Only on text being typed in, with no context-menu provider round it, is the menu the browser’s.',
    'Rest 350 ms on the name: its tooltip with the name, “K” beside “Add a keyframe” when the slot is shown, and `about`.',
    'Wheel and pinch change nothing.',
  ],
  touch: [
    'A 52 px row, the whole row the target but the key slot, which is its own 44 × 44 target at the far end, 8 px from the rest; a tap opens the Dial.',
    'The name in 15 px with `about` under it in 13 px; the value written on the right; the empty diamond always drawn (an outline in ink 3), since there is no hover.',
    'A long press (450 ms, under 8 px): the value’s menu as a sheet of lines.',
    'Vertical travel past 8 px scrolls the list; a sideways swipe on the row is left to the consumer’s list.',
    'The sentence is written under the name, and again in the Dial. Under it stands an error, in the danger colour, or the reason the row is off.',
  ],
  a11y: {
    role: 'A group (role group) labelled by the name, holding the control (APG Spinbutton or Slider) and the key slot (APG Button).',
    name: 'The visible name, by id; the control is aria-labelledby the name; `about` is its aria-describedby.',
    says: 'The control’s value text is “0.64 seconds”. Its description says, in this order: `about`, “A keyframe here.” or “Keyframes at other moments.”, “Follows ….” with the name of `linked`, “Changed.”, the error and the reason it is off.',
    notes: [
      'Tab order: the control, then the key slot; the name is not a stop (its scrub is a pointer shortcut for keys that exist).',
      'The menu by ⇧ F10 and the Menu key; focus goes into the menu and returns to the control when it closes.',
      'Reduced motion: nothing of the row moves; colour changes have no duration.',
    ],
  },
  tokens: [
    '--pu-row-name',
    '--pu-row-name-wide',
    '--pu-row-gap',
    '--pu-row-key',
    '--pu-row-inset',
    '--pu-row',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-off',
    '--pu-accent',
    '--pu-key',
    '--pu-key-soft',
    '--pu-line',
    '--pu-type',
    '--pu-tooltip-delay',
    '--pu-duration-fast',
  ],
  doDont: [
    { do: 'Use one row for every value: name, link, control, key slot.', dont: 'Add a reset button, a lock or any second action to the row: they belong in its menu.' },
    { do: 'Keep the key slot’s column on every row of a panel, keyed or not.', dont: 'Let rows without keys close up so their controls start further right or left: nothing moves under the pointer.' },
    { do: 'Say keyed by the name’s ink and the diamond’s shape.', dont: 'Draw a coloured bar down the row’s left edge: never a line along one edge of a rounded shape.' },
    { do: 'Give `about` one sentence of what the value does.', dont: 'Explain a value in its name: a long name is cut with an ellipsis.' },
  ],
  size: 45788,
};
