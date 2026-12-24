import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Keyframe (the diamond)',
  family: 'values',
  release: '0.0',
  entry: '/draft',
  exports: [
    'Keyframe',
    'KeyframeProps',
  ],
  purpose: 'The key slot. Its shape says whether a value moves in time (no keys; keys elsewhere, so the value is animated between them; a key at the playhead), and a press adds or deletes the key here.',
  anatomy: [
    { part: 'Button', measure: '20 × 20 px, radius 5 (comfortable 24 × 24, radius 8; touch 44 × 44, radius 8)', note: 'The same box in all three states' },
    { part: 'Diamond', measure: '12 px, drawn on the 16 px grid with a 1.5 px stroke (comfortable 14, touch 16)', note: 'none: an outline in ink 3. some: an outline with a dot in the middle, in the key colour. here: filled, in the key colour' },
    { part: 'Hover', measure: 'The well one step up under the pointer, in 140 ms; ink 1 for none' },
  ],
  api: `import type { HTMLAttributes, JSX, ReactElement, Ref } from 'react';
// Keyed: see Value.
// MenuEntry: see Menu.

export function Keyframe(props: KeyframeProps): JSX.Element;

export type KeyframeProps = {
  state: Keyed;
  /** The press. What it means (add here, delete here) is the consumer's. */
  onToggle?: () => void;
  /** The value's name, said with the action: "Add a keyframe: Glow". */
  label?: string;
  disabled?: boolean;
  /** Its right-click menu; by default the one line of its press; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  ref?: Ref<HTMLButtonElement>;
  render?: RenderProp<{
    state: Keyed;
  }>;
};

// Not exported: what the types above are made of.

/** Replaces the element a part draws (render={<a href="…" />}), or draws it from props and state. */
type RenderProp<S> = ReactElement | ((props: HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement>;
}, state: S) => ReactElement);`,
  example: `function Glow() {
  const [time, setTime] = useState(0);
  const [keys, setKeys] = useState<readonly number[]>([0]);
  const here = keys.includes(time);
  return (
    <div>
      <Value label="Time" value={time} min={0} max={2} step={0.5} resetValue={0} unit="s"
        onInput={setTime} onCommit={(c) => setTime(c.value)} />
      <Keyframe label="Glow" state={keys.length === 0 ? 'none' : here ? 'here' : 'some'}
        onToggle={() => setKeys(here ? keys.filter((t) => t !== time) : [...keys, time])} />
    </div>
  );
}`,
  contract: [
    'A press calls onToggle once. The diamond never changes its own state: `state` comes in.',
    'What a press means is yours to write: by convention none or some adds a key at the playhead with the value there, and here deletes the key here, each one step of your history.',
    'Its words come from messages: addKeyframe (“Add a keyframe”) for none and some, deleteKeyframe (“Delete the keyframe”) for here; keysElsewhere (“Keyframes at other moments”) is its description for some.',
    'The default menu holds the one line of the press; `menu` puts your own lines in its place, and menu={false} leaves the press to what is round it.',
    'Never: grows, moves or changes its box between states; tells its state by colour alone (the shape says it too).',
  ],
  states: [
    { state: 'rest', shows: 'The outline in ink 3 (none), the dotted outline (some) or the filled diamond (here) in the key colour. Inside a ValueRow at a desk, none is shown only on hover or focus.' },
    { state: 'hover', shows: 'The well one step up in 140 ms; none turns ink 1.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms at a desk; under a finger it keeps its size.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside its box.' },
    { state: 'disabled', shows: 'At 40%, no hover, no press.' },
    { state: 'keyed', shows: 'state="here": the filled diamond in the key colour.' },
    { state: 'between', shows: 'state="some": the outline with a dot, in the key colour.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it.' },
    { keys: 'Space', does: 'Press it; the key goes no further, so an application’s Play on Space does not also run.' },
    { keys: 'K', does: 'In a ValueRow, with the pointer over the row or the keyboard on its track: the same press. Standing alone it hears no K.' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press: onToggle.',
    'Right click: its menu at the pointer, never the browser’s.',
    'Rest 350 ms: its tooltip, “Add a keyframe” or “Delete the keyframe”, with K where a row listens for it.',
  ],
  touch: [
    'The same component at 44 × 44 px; in a ValueRow it is always drawn.',
    'A long press: its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'Button (the APG Button pattern); no aria-pressed: the name says the action.',
    name: 'messages.addKeyframe or messages.deleteKeyframe, with the value’s label: “Add a keyframe: Glow”.',
    says: 'Its name, and for some the description “Keyframes at other moments”; after a press its name is the next action’s.',
    notes: [
      'Reduced motion: the press does not scale.',
    ],
  },
  tokens: [
    '--pu-row-key',
    '--pu-radius-md',
    '--pu-key',
    '--pu-ink-3',
    '--pu-ink-1',
    '--pu-well-hover',
    '--pu-focus-ring',
    '--pu-icon-sm',
    '--pu-target',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
  ],
  doDont: [
    { do: 'Tell the three states by shape: outline, outline with a dot, filled.', dont: 'Tell them by colour alone.' },
    { do: 'Keep the same box in all states, the icon swapped in place.', dont: 'Grow the filled diamond or move it when it changes.' },
    { do: 'Draw the diamond at its drawn size (12, 14 or 16 px).', dont: 'Squeeze it to fit a smaller box.' },
  ],
  size: 27863,
};
