import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ColourValue',
  family: 'colour',
  release: '0.5',
  entry: '/draft',
  exports: [
    'ColourValue',
    'ColourValueProps',
  ],
  purpose: 'A colour in its row: the name, the chain when it follows a named colour, a field with the swatch and the colour’s name or code that opens the picker beside it, and the key slot. Alone (bare) it is the field only, as Lights’ renderColour asks.',
  anatomy: [
    { part: 'Row', measure: 'ValueRow’s housing (ValueRow.Custom): name 76 px (96 once the row is 320 px wide), the chain 20 px when linked, the field, the key slot 20 px; at least 24 px tall (touch 52)' },
    { part: 'Field', measure: '24 px tall, the well, radius 7, padding 0 6 0 4 px: a 16 px swatch (squircle), 6 px, then the name or the code in 12 px tabular ink 1, cut at the end', note: 'Linked: the named colour’s name; otherwise the code in capitals' },
    { part: 'Opacity', measure: 'With alpha below 100%: the share in 11 px ink 3 at the field’s end (“60%”)', note: 'Not while mixed' },
    { part: 'Bare', measure: 'The field alone, as wide as its place' },
    { part: 'Touch', measure: 'A 52 px row: the name in 15 px with the swatch (24 px) and the name or code at the end, then the key slot (44 px); a tap anywhere but the key slot opens the picker’s sheet' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Controlled, Keyed: see Value.
// ColourOffers, LinkedColour: see ColourPicker.
// ValueEvents: see useValue.
// MenuEntry: see Menu.

export function ColourValue(props: ColourValueProps): JSX.Element;

export type ColourValueProps = Controlled<LinkedColour> & ValueEvents<LinkedColour> & ColourOffers & {
  /** Its name, and what its commits are called. */
  label: string;
  /** Its sentence, on a rest on the name. */
  about?: string;
  /** What Reset and a double-click on the name return to; left out, there is no reset. */
  resetValue?: LinkedColour;
  keyed?: Keyed;
  onKey?(): void;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  error?: string;
  loading?: boolean;
  /** Its right-click menu; a default is given; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  /** The field only, with no row: for a place of its own (Lights' renderColour). */
  bare?: boolean;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function Painted({ start }: { start: LightsValue }) {
  const [lights, setLights] = useState(start);
  const history = useHistory({ keys: true });
  const paint = (id: string, colour: string): LightsValue => ({ ...lights, lights: lights.lights.map((l) => (l.id === id ? { ...l, colour } : l)) });
  return (
    <Lights value={lights} onInput={setLights} onCancel={setLights}
      onCommit={(c) => { setLights(c.value); history.record(c, setLights); }}
      renderColour={(id, colour) => (
        <ColourValue bare label={'Light ' + (lights.lights.findIndex((l) => l.id === id) + 1)} value={{ value: colour }}
          onInput={(v) => setLights(paint(id, v.value))} onCancel={(v) => setLights(paint(id, v.value))}
          onCommit={(c) => { const next = paint(id, c.value.value); setLights(next); history.record({ ...c, value: next, from: paint(id, c.from.value) }, setLights); }} />
      )} />
  );
}`,
  contract: [
    'Everything of the picker’s contract holds: a press on the field opens ColourPicker beside it (a Popover anchored to the field; a Sheet under touch), a second press closes it, and its inputs, commits and cancels are this value’s own.',
    'Lights’ renderColour(id, colour) is filled by a bare ColourValue: the consumer applies its inputs and cancels to the light’s colour and records its commit as a commit of the whole LightsValue (value and from both made from the light’s colour), so one change of colour is one step of the same history as the rest of Lights (the example).',
    'Linked: the field says the named colour’s name, the row its chain (messages.linkedTo(name)); the colour drawn is the palette’s current colour for that id (resolveColour), so changing the named colour moves this value at once, without a commit of its own.',
    'The default menu: Pick from the screen (I), Copy colour (⌘ C: the code), Paste colour (⌘ V: any text the picker reads as a code, one commit; other text says messages.colour.notAColour), a separator, Unlink (when linked: keeps the colour, drops the link, one commit), Reset to default (with `resetValue`). While mixed there is no code to copy.',
    'Keys on the field: ↵ and Space open the picker; I picks from the screen; ⌘ C and ⌘ V copy and paste; K keys the value (onKey), in a row with the pointer over it too.',
    'As a row it is ValueRow.Custom: the name scrubs nothing (a colour has no step) and a double-click on it resets; the key slot, mixed, error and loading look as every value’s.',
    'Never: opens the browser’s colour picker; shows a link’s name while the colour differs from the named one.',
  ],
  states: [
    { state: 'rest', shows: 'The swatch and the code (or the named colour’s name) in the well.' },
    { state: 'hover', shows: 'The well one step up in 140 ms.' },
    { state: 'pressed', shows: 'The field keeps the pressed fill while its picker is open.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the field.' },
    { state: 'disabled', shows: 'At 40%, no picker; the reason in the tooltip (touch: a caption).' },
    { state: 'mixed', shows: 'A split swatch and “Mixed” in ink 3; a pick sets them all.' },
    { state: 'keyed', shows: 'A key here: the name and the diamond in the key colour.' },
    { state: 'between', shows: 'Keys elsewhere: the diamond with its dot; the name in the key colour, the field’s well tinted 16% with it. The colour shown is the `value` given: give the one at the playhead.' },
    { state: 'linked', shows: 'The chain after the name, the field saying the named colour’s name, the swatch’s accent ring.' },
    { state: 'error', shows: 'An even 1 px danger ring round the field; the reason on rest (touch: a caption).' },
    { state: 'loading', shows: 'The field as a still well of its own size.' },
  ],
  keys: [
    { keys: '↵', does: 'Open the picker; its own keys are the ColourPicker’s.' },
    { keys: 'Space', does: 'Open the picker.' },
    { keys: 'I', does: 'With the keyboard on the field: pick a colour from the screen.' },
    { keys: '⌘ C', does: 'Copy the colour’s code.' },
    { keys: '⌘ V', does: 'Paste a colour, one commit.' },
    { keys: 'K', does: 'Calls onKey, to add or remove a keyframe: with the keyboard on the field or, in a row, the pointer over it.' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press the field: the picker beside it; press it again: closed.',
    'Double-click the name: back to `resetValue`, one commit.',
    'Right click the row (bare: the field): its menu, never the browser’s.',
  ],
  touch: [
    'The same: a 52 px row, a tap opens the picker as a sheet with the regular field and the three Dials; a long press opens its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'A group named by its name (ValueRow’s; none when bare), holding the field: a button with aria-haspopup="dialog" and aria-expanded.',
    name: '“Ground: Lagoon” or “Ground: #3CB4C8” (the label and the colour’s name or code), then its opacity below 100%; bare in a row of your own, that row’s name in place of the label.',
    says: 'After a commit the colour as the picker says it (“#3CB4C8, Lagoon, blue-green”), in a polite live region; linked, messages.linkedTo(name) (“Follows Lagoon”) is part of its description.',
    notes: [
      'aria-invalid with an error, and the reason as its description; loading is a status with aria-busy.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-radius-control',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-key-soft',
    '--pu-danger',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-row-name',
    '--pu-control-sm',
    '--pu-colourvalue-swatch',
    '--pu-colourvalue-pad',
  ],
  doDont: [
    { do: 'Fill Lights’ renderColour with a bare ColourValue and record its commit as a commit of the lights.', dont: 'Keep a light’s colour in a history of its own beside Lights’.' },
    { do: 'Say the named colour’s name in the field when linked.', dont: 'Show only a swatch: say the colour.' },
  ],
  size: 68080,
};
