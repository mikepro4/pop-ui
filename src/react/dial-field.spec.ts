import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'DialField',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'DialField',
    'DialFieldProps',
  ],
  purpose: 'A number in a place of its own, for a hand and for a finger: at a desk it is a Value, and under a finger a readout of the same number, whose tap opens the Dial in a sheet. For a size, a handle, a number in a bar; where its name has a place beside it, a ValueRow does the same.',
  anatomy: [
    { part: 'Field', measure: 'At a desk: a Value, 24 px tall (32 comfortable), as wide as what holds it' },
    { part: 'Readout', measure: 'Under a finger: 44 px tall, as wide as what holds it, on the value’s well; `prefix` and the unit in ink 3, the figure at 16 px in ink 1, 4 px apart, 12 px from the edge' },
    { part: 'Sheet', measure: 'The Dial, in a modal sheet fitted to it and titled with `label`' },
  ],
  api: `import type { JSX } from 'react';
// ValueProps: see Value.

/** A number in a place of its own: a Value at a desk; under a finger, a readout whose tap opens the Dial in a sheet. */
export function DialField(props: DialFieldProps): JSX.Element;

/** What \`Value\` takes, for a number that its application holds. Left out is what a readout has no look for: a number kept
 *  by the part itself, an error, a loading well, a form's hidden input, and what is on the field's own element. */
export type DialFieldProps = Omit<ValueProps, 'value' | 'defaultValue' | 'error' | 'loading' | 'name' | 'id' | 'ref'> & {
  value: number;
};`,
  contract: [
    'At a desk it is the Value of the same props: its keys, its typed sums, its scrub and its menu, one commit per gesture.',
    'Under a finger a tap opens the Dial, and what is done there is told as the Dial tells it: moves by onInput, one onCommit as a gesture ends, or one onCancel. Closed, the sheet gives the focus back to the readout.',
    'The number is the application’s: `value` is always given, and what is drawn follows it.',
    'The readout writes its number short (0.3 and not 0.30), in the page’s language, with the decimals of `precision`; without one, two, or one more than the step has where that is more. `format` writes it in its own way.',
    '`look` and `pixelsPerStep` are the field’s, at a desk. Under a finger `prefix` is read and scrubs nothing.',
  ],
  states: [
    { state: 'rest', shows: 'At a desk as a Value. Under a finger the well, with the figure in ink 1.' },
    { state: 'open', shows: 'The readout’s well one step up, while its sheet is open.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring, of the field or of the readout.' },
    { state: 'mixed', shows: 'The word Mixed in ink 3 and no unit; its Dial starts from the `value` given.' },
    { state: 'between', shows: 'keyed="some": the well tinted with the key colour.' },
    { state: 'disabled', shows: 'At 40%; no press opens the Dial. A reason given as words is said with its name, and drawn on rest at a desk.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'At a desk, in the field: a step up or down, with every other key of a Value.' },
    { keys: '↵', does: 'On the readout: open the Dial.' },
    { keys: 'Space', does: 'On the readout: open the Dial.' },
    { keys: 'Esc', does: 'In the sheet: take back a turn that goes on; else close it.' },
  ],
  pointer: [
    'As a Value: its letter scrubs, a track is dragged, a right click opens the value’s menu.',
  ],
  touch: [
    'A tap anywhere on the readout: the Dial in a sheet, with its Reset, its steps and its number pad.',
    'A hold on the readout is left to what is round it: a panel’s menu, or a context-menu provider’s.',
  ],
  a11y: {
    role: 'At a desk a spinbutton, or a slider with look="track" (see Value). Under a finger a button that says it opens a dialog, and whether it is open.',
    name: '`label`; the readout says its number too, the unit in words: “Opacity: 80 percent”.',
    says: 'Nothing of its own: in the sheet the Dial’s ruler says its value.',
    notes: [
      'The sheet is named by `label`, and the Dial in it does not draw that name again.',
      'What a sum leaves past the last true digit (80.00000000000001) is not said: it is 80 in the field, on the readout and on the ruler.',
    ],
  },
  tokens: [
    '--pu-value-height',
    '--pu-value-pad',
    '--pu-well',
    '--pu-well-hover',
    '--pu-key-soft',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-radius-control',
    '--pu-type-field',
    '--pu-weight-label',
  ],
  doDont: [
    { do: 'Use it for a number whose name is a letter inside it, or that a bar has no room to name.', dont: 'Put a name beside it by hand: that is a ValueRow, whose whole line opens the Dial.' },
    { do: 'Write the reason it is off somewhere near, for a finger that cannot rest on it.', dont: 'Leave a readout at 40% with no word of why.' },
  ],
  size: 44933,
};
