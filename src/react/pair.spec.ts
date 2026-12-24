import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Pair',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Pair',
    'PairSide',
    'PairProps',
    'NUMBERS_MESSAGES',
    'NumbersMessages',
  ],
  purpose: 'Two numbers of one thing on one line, each with its letter (W and H, X and Y), and a link that keeps their proportion. One value of two numbers, so a linked change of both is one commit and one undo step.',
  anatomy: [
    { part: 'Pair', measure: 'Two Value fields of equal width, 4 px apart (touch: two rows), then the link', note: 'minmax(0, 1fr) each, so neither field changes width as its digits change' },
    { part: 'Letters', measure: 'Each field’s prefix: one letter at 11 px weight 500 in ink 3, 22 px wide; it scrubs its own number' },
    { part: 'Link', measure: 'An IconButton of 20 px after the two fields, 4 px from them, the chain icon 12 px; ink 3 off, the accent when linked', note: 'Drawn when `linked` or `onLink` is given. At the end, never between the two fields' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled, Keyed: see Value.
// ValueEvents: see useValue.

export function Pair(props: PairProps): JSX.Element;

export type PairSide = {
  /** The number's own name, said and shown in its tooltip: "Width". */
  label: string;
  /** The letter inside its field: "W". It scrubs the number. */
  prefix?: ReactNode;
  step: number;
  resetValue: number;
  min?: number;
  max?: number;
  unit?: string;
  precision?: number;
};

export type PairProps = Controlled<readonly [number, number]> & ValueEvents<readonly [number, number]> & {
  /** The thing both numbers belong to: "Size". The commit's label. */
  label: string;
  sides: readonly [PairSide, PairSide];
  /** Keep the proportion: a change of one moves the other by the same factor. */
  linked?: boolean;
  onLink?(linked: boolean): void;
  /** One side mixed in a selection of several. */
  mixed?: readonly [boolean, boolean];
  keyed?: Keyed;
  /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
  disabled?: boolean | string;
  /** Rings the number outside its own limits, or both when neither is. */
  error?: string;
  loading?: boolean;
  ref?: Ref<HTMLDivElement>;
};

export const NUMBERS_MESSAGES: NumbersMessages;

export type NumbersMessages = {
  /** The name of an angle's dial, beside its number field's: "Turn, dial". */
  dialOf: (label: string) => string;
  /** The link of a pair: its name, and its tooltip while it is on. */
  keepProportion: string;
  keepProportionOn: string;
  /** Said once when a linked change moved the other number too: "Height, 1350 pixels". */
  followed: (label: string, said: string) => string;
  /** The two ends of a range, when it is given no names. */
  from: string;
  to: string;
  /** An end's name: "Levels, from". */
  endOf: (label: string, end: string) => string;
  /** Both numbers of a range written together: on a row under a finger, and over the span while it is moved. */
  span: (from: string, to: string) => string;
};`,
  example: `function SizeRow() {
  const [size, setSize] = useState<readonly [number, number]>([1080, 1350]);
  const [linked, setLinked] = useState(true);
  return (
    <ValueRow.Custom label="Size" onReset={() => setSize([1080, 1350])}>
      <Pair label="Size" value={size} linked={linked} onLink={setLinked}
        sides={[
          { label: 'Width', prefix: 'W', unit: 'px', step: 1, min: 1, resetValue: 1080 },
          { label: 'Height', prefix: 'H', unit: 'px', step: 1, min: 1, resetValue: 1350 },
        ]}
        onInput={setSize} onCancel={setSize} onCommit={(c) => setSize(c.value)} />
    </ValueRow.Custom>
  );
}`,
  contract: [
    'The value is both numbers: every onInput and onCommit carries the pair, so a linked change is one commit ({ value: [w, h], from: [w0, h0], gesture, label }) and one undo step.',
    'Each side is a Value field with its own step, range, unit and letter; each keeps Value’s gestures (a scrub on its letter, keys, typed sums, Esc). A gesture on either side is a gesture of the pair.',
    'Linked: the other side moves by the factor the changed side moved, measured from the values at the gesture’s start (so rounding does not drift over a long scrub); the other side is clamped to its own range, and when it reaches an end the changed side stops too, so the proportion holds. A side at 0 cannot carry a factor: then the other side does not move.',
    'The link is not a value: pressing it calls onLink(linked) and nothing else; a consumer that keeps the link in its document records it itself.',
    'A double-click on a letter resets that side alone (linked: the other side follows by the factor); the row’s reset (ValueRow.Custom’s onReset) is the consumer’s whole reset.',
    'Never: anything between the two fields; a field that widens as digits change; two commits for one linked gesture.',
  ],
  states: [
    { state: 'rest', shows: 'Two fields at rest, the link in ink 3 (off) or the accent (linked).' },
    { state: 'hover', shows: 'The field under the pointer one step up in 140 ms; the link’s well on its own hover.' },
    { state: 'focus', shows: 'The focused field’s 1.5 px accent ring; the link button its own.' },
    { state: 'scrubbing', shows: 'The scrubbed letter in ink 1; linked, the other field’s number follows at once, no easing.' },
    { state: 'disabled', shows: 'Both fields and the link at 40%; the reason on rest.' },
    { state: 'mixed', shows: 'A mixed side says Mixed; a linked gesture on the other side leaves a mixed side mixed (its factor is applied to each value of the selection by the consumer).' },
    { state: 'keyed', shows: 'The row’s name and diamond say it; the fields at rest.' },
    { state: 'between', shows: 'Both wells tinted with the key colour at 16%.' },
    { state: 'linked', shows: 'The chain in the accent; its tooltip says “Keep the proportion: on”.' },
    { state: 'error', shows: 'An even 1 px danger ring round the side that is wrong; the reason on rest.' },
    { state: 'loading', shows: 'Both fields as wells of their size that breathe once, not focusable; the link takes no press.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'In a field: one step of that side (linked: the other follows).' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: 'PgUp', does: 'Ten steps up.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: '⇥', does: 'Keep, and from the first field to the second, then the link.' },
    { keys: '↵', does: 'In a field: keep what was typed. On the link: turn it on or off.' },
    { keys: 'Space', does: 'On the link: turn it on or off.' },
    { keys: 'Esc', does: 'Put the pair back as it was when the gesture began, and leave the field.' },
    { keys: '⌘ Z', does: 'In a field, with something typed and not kept: drop it. Otherwise it passes on to your history.' },
    { keys: '⇧ F10', does: 'The menu of the number the keyboard is in; in a row, the row’s.' },
  ],
  pointer: [
    'Scrub a letter sideways: that side moves 1 step per 2 px (linked: the other by the factor).',
    'Double-click a letter: that side back to its resetValue.',
    'Press the link: keep the proportion, or stop keeping it.',
    'Right click: in a row the row’s menu; alone the menu of the number under the pointer. Only on a number being typed in, with no context-menu provider round it, is the menu the browser’s.',
  ],
  touch: [
    'Two rows, in a ValueRow or alone: each side its own 52 px row with its letter and number; a tap opens the Dial for that side, and with the link on, the Dial’s moves move the other row’s number too, one commit for both.',
    'The link sits on the first row’s end as a 44 px target, 8 px from the number.',
  ],
  a11y: {
    role: 'A group (role group) named by `label`, holding two spinbuttons and a toggle button.',
    name: 'Each field by its side’s label (“Width”), described by the pair’s label; the link “Keep the proportion”.',
    says: 'Each field’s value text has its unit in words: “1080 pixels”. After a linked change the other side is said once in a polite live region: “Height, 1350 pixels”. Under a finger each side is a button, “Width: 1080 pixels”, that opens its Dial.',
    notes: [
      'The link is a toggle with aria-pressed.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-key-soft',
    '--pu-value-prefix',
    '--pu-row-gap',
    '--pu-pair-gap',
    '--pu-pair-link',
  ],
  doDont: [
    { do: 'Use one Pair for two numbers of one thing (a size, a place).', dont: 'Draw two ValueRows for width and height at a desk: the link has nowhere to sit.' },
    { do: 'Keep the link at the end of the two fields.', dont: 'Put the chain between the numbers, where it moves the second field.' },
  ],
  size: 47492,
};
