import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Switch, Checkbox',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Switch',
    'ToggleBaseProps',
    'SwitchProps',
    'CheckboxProps',
    'Checkbox',
  ],
  purpose: 'On or off. A Switch takes effect at once (a setting); a Checkbox ticks one of several in a list, and can say “some” for a group whose items are partly ticked. Both are native checkboxes underneath, so forms, keyboards and readers know them before any script runs.',
  anatomy: [
    { part: 'Switch track', measure: '28 × 16 px (comfortable 32 × 20, touch 44 × 26), a true pill (corner-shape round); off: the fill 3 (10%); on: --pu-accent-fill', note: 'Centred in a target of the scope’s height (24, 32, 44)' },
    { part: 'Switch thumb', measure: '12 px (comfortable 16, touch 22), a true circle, 2 px inset; off: ink 2 at the start; on: white (--pu-on-accent) at the end; moves in 140 ms on the out curve' },
    { part: 'Checkbox box', measure: '14 px (comfortable 18, touch 22) in a target of the scope’s height; radius 4 as a superellipse; off: the fill 3 with an even 1 px ring of ink 3; ticked or some: the accent fill' },
    { part: 'Tick and dash', measure: 'A 12 px tick (or an 8 × 1.5 px dash for some) in white (--pu-on-accent) on the accent fill, drawn inline' },
    { part: 'Label', measure: '12 px in ink 1 after the control, 8 px from it (labelFirst: before it, the control at the line’s far end); part of the target; a hint under it at 11 px in ink 3', note: 'In a ValueRow.Custom the row’s name is the label, and its own is not drawn unless showLabel is true' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled: see Value.
// Commit: see useValue.

/** A setting that takes effect at once: on by the accent and the thumb's place together. */
export function Switch(props: SwitchProps): JSX.Element;

export type ToggleBaseProps = Controlled<boolean> & {
  /** The accessible name and the commit's label. */
  label: string;
  /** Draw the label beside the control. Default true; false inside a ValueRow.Custom, whose name says it. */
  showLabel?: boolean;
  /** A quiet line under the label. */
  hint?: ReactNode;
  /** The label first and the control at the line's far end: a line of a settings list. */
  labelFirst?: boolean;
  onCommit(commit: Commit<boolean>): void;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** What is wrong, in words (a box that must be ticked): the danger ring, and the words under it. */
  error?: string;
  /** A still well of its size; the label stays. */
  loading?: boolean;
  /** Its name in a form. */
  name?: string;
  id?: string;
  ref?: Ref<HTMLInputElement>;
};

export type SwitchProps = ToggleBaseProps & {
  /** Several chosen, some of them on: the thumb in the middle; a press turns all on. */
  mixed?: boolean;
};

export type CheckboxProps = ToggleBaseProps & {
  /** Some of what it stands for is ticked: the dash. A press ticks all. */
  some?: boolean;
};

/** One of several in a list, or an item of a form that is sent later. */
export const Checkbox: ((props: CheckboxProps) => JSX.Element) & {
  Group: (props: {
    label: string;
    children: ReactNode;
  }) => JSX.Element;
};`,
  example: `function LoopRow() {
  const [loop, setLoop] = useState(true);
  const [sound, setSound] = useState(true);
  const [captions, setCaptions] = useState(false);
  return (
    <>
      <ValueRow.Custom label="Loop">
        <Switch label="Loop" value={loop} onCommit={(c) => setLoop(c.value)} />
      </ValueRow.Custom>
      <Checkbox.Group label="Export">
        <Checkbox label="Sound" value={sound} onCommit={(c) => setSound(c.value)} />
        <Checkbox label="Captions" value={captions} onCommit={(c) => setCaptions(c.value)} />
      </Checkbox.Group>
    </>
  );
}`,
  contract: [
    'A press anywhere on the control or its label is one commit ({ value, from, gesture: "set:n", label }); Space on the focused control is one commit with gesture "key:n".',
    'mixed (Switch) and some (Checkbox): a press turns everything on (value true, from false); the consumer sets each of its things.',
    'disabled={true}: a native disabled input. disabled="a reason": focusable, aria-disabled, no change, the reason in the tooltip and the description.',
    'loading: the control holds its place as an empty well, aria-busy, no change.',
    'Nothing about the line moves between on and off: the thumb moves inside its track and the label stays.',
    'A Switch is for what takes effect at once; a Checkbox is for an item of a list or a form that is sent later.',
    'Never: a hue other than the accent for on; a track that is a squircle; a label that changes with the state (“On”, “Off” beside the switch: the switch says it).',
  ],
  states: [
    { state: 'rest', shows: 'Off: the track or box at fill 3 (the box with its ink 3 ring). On: the accent fill with the white thumb or tick.' },
    { state: 'hover', shows: 'Off: the track or box one step up (fill 3 to the well’s hover over it); on: --pu-accent-fill-hover; in 140 ms.' },
    { state: 'pressed', shows: 'The thumb widens by 2 px toward the travel while pressed; the box gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'The focus ring inside the track’s or box’s edge, round with it: the accent when off, white (--pu-focus-ring-on-accent) on the accent fill when on.' },
    { state: 'disabled', shows: 'At 40%, the label in the disabled ink; the reason on rest.' },
    { state: 'mixed', shows: 'Switch: the thumb in the middle of a fill 3 track. Checkbox (some): the accent-fill box with the white dash.' },
    { state: 'keyed', shows: 'A switch keyed in time: the track’s on fill is the key colour instead of the accent, its thumb dark; its row’s name and diamond say it.' },
    { state: 'error', shows: 'An even 1 px danger ring inside the track or box, and the words under it. In a row the words are its tooltip, and a caption under a finger.' },
    { state: 'loading', shows: 'An empty well of the track’s or box’s size; the label stays.' },
  ],
  keys: [
    { keys: 'Space', does: 'Turn it on or off (the native checkbox’s key).' },
    { keys: '⇥', does: 'To the next control.' },
  ],
  pointer: [
    'Press the control or its label: on or off.',
    'Rest 350 ms on a disabled one: its reason.',
    'Right click: the row’s or the surface’s menu; never the browser’s.',
    'A drag of the thumb is not a gesture (a press is enough at these sizes).',
  ],
  touch: [
    'The same at 44: the switch 44 × 26 in a 44 px target, the box 22 in a 44 px target, the label part of the target, 15 px words.',
    'A long press: the row’s menu as a sheet of lines.',
  ],
  a11y: {
    role: 'Switch: an input type checkbox with role switch (the APG Switch pattern). Checkbox: a native checkbox (the APG Checkbox pattern), set `indeterminate` for some, which a browser gives as mixed.',
    name: 'The label (visible, or aria-label when it is not drawn), or in a row the row’s name; the hint, the error and the reason as the description.',
    says: 'The name, the role and the state (on or off; ticked, not ticked or mixed), all of them the native input’s own.',
    notes: [
      'A mixed Switch says messages.mixed as its description (the switch role has no mixed state).',
      'Reduced motion: the thumb jumps, and the box does not give.',
    ],
  },
  tokens: [
    '--pu-fill-3',
    '--pu-well-hover',
    '--pu-accent',
    '--pu-on-accent',
    '--pu-key',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-danger',
    '--pu-radius-round',
    '--pu-radius-sm',
    '--pu-corner-shape',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-ease-out',
    '--pu-switch-w',
    '--pu-switch-h',
    '--pu-checkbox-box',
    '--pu-switch-thumb',
  ],
  doDont: [
    { do: 'Use a Switch for a setting that takes effect at once.', dont: 'Use a Switch in a form that is sent with a button: that is a Checkbox.' },
    { do: 'Draw the switch’s track and thumb as true circles and pills.', dont: 'Let the superellipse turn the track into a rounded rectangle.' },
    { do: 'Say on by the accent fill and the thumb’s place together.', dont: 'Write “On” or “Off” beside the switch.' },
  ],
  size: 9126,
};
