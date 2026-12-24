import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Segmented',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Segmented',
    'SegmentedOption',
    'SegmentedProps',
  ],
  purpose: 'One choice of two to five short words (or icons), all visible at once, of equal widths, the chosen one a step of fill with the word in the middle. Pressing one is a commit. For more choices or long words, Select.',
  anatomy: [
    { part: 'Track', measure: '--pu-value-height tall (24 compact, 32 comfortable, 44 touch); a 2 px inset; radius --pu-radius-control; the fill 2 (7%)' },
    { part: 'Segment', measure: 'Equal widths always (minmax(0, 1fr) each), 2 px apart; its radius the track’s less the inset (concentric); padding 8 px each side (12 touch; 4 when it fills its place)', note: 'As wide as the widest word times the count, or the container’s width when fill' },
    { part: 'Word', measure: '12 px weight 500, the same weight chosen or not; ink 2, ink 1 when chosen or hovered; centred; one line' },
    { part: 'Icon', measure: '12 px (the icon’s small size), before the word or alone in the middle; an icon-only segment carries its name for the tooltip and the reader' },
    { part: 'Chosen', measure: 'The fill chosen (14% white) on the segment; the word in ink 1' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// IconLike: see Menu.
// Controlled: see Value.
// ValueEvents: see useValue.

export function Segmented<T extends string = string>(props: SegmentedProps<T>): JSX.Element;

export type SegmentedOption<T extends string = string> = {
  value: T;
  /** One or two short words, or nothing when an icon says it. */
  label?: ReactNode;
  icon?: IconLike;
  /** The name when the label is not words (an icon): its tooltip and its accessible name. */
  name?: string;
  /** The key that chooses it, as the key table writes it: "⌘ 1". Shown in its tooltip with its name. */
  keys?: string;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type SegmentedProps<T extends string = string> = Controlled<T> & ValueEvents<T> & {
  /** Names the choice for a reader and is the commit's label: "Fit". Not shown. */
  label: string;
  /** Two to five. A plain string is its own word. */
  options: readonly (T | SegmentedOption<T>)[];
  /** As wide as its container (the default inside a ValueRow.Custom), else the widest segment times the count. */
  fill?: boolean;
  /** Several things chosen, with different values: no segment is chosen, and a press commits whatever it is on. */
  mixed?: boolean;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** A still well of its size. */
  loading?: boolean;
  /** Adds a hidden input to a form. */
  name?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function FitRow() {
  const [fit, setFit] = useState<'fill' | 'fit' | 'crop'>('fill');
  return (
    <ValueRow.Custom label="Fit" onReset={() => setFit('fill')}>
      <Segmented label="Fit" value={fit}
        options={[{ value: 'fill', label: 'Fill' }, { value: 'fit', label: 'Fit' }, { value: 'crop', label: 'Crop' }]}
        onCommit={(c) => setFit(c.value)} />
    </ValueRow.Custom>
  );
}`,
  contract: [
    'A press on a segment that is not chosen is one commit ({ value, from, gesture: "set:n", or "key:n" by the keyboard, label }); a press on the chosen one commits nothing, unless `mixed`: then any press commits.',
    'The arrows move focus and the choice together (the radio group pattern): each step is an onInput, and there is one commit when the last arrow is let go. Held, an arrow stops at the ends; pressed afresh it goes round.',
    'Widths are equal and fixed whatever is chosen; the word keeps its weight chosen or not; nothing moves under the pointer.',
    'Two to five options. More than five warns once in development: use Select. An option is never wrapped onto two lines; a word that does not fit its segment is cut with an ellipsis and its whole word goes to the tooltip.',
    'Controlled by value, or uncontrolled by defaultValue (the component keeps the choice and still calls onCommit).',
    'Never: segments as wide as their words; a chosen word in bold; a line under the chosen segment; a size prop.',
  ],
  states: [
    { state: 'rest', shows: 'The track at fill 2, words in ink 2, the chosen segment at the fill chosen with its word in ink 1.' },
    { state: 'hover', shows: 'The word under the pointer in ink 1 in 140 ms; the segment no fill of its own (the chosen one keeps its fill).' },
    { state: 'pressed', shows: 'The pressed segment takes the press fill (12%) at once; it does not scale (its neighbours would seem to move).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the focused segment.' },
    { state: 'disabled', shows: 'The whole control at 40%, or one segment’s word in the disabled ink; the reason on rest.' },
    { state: 'mixed', shows: 'No segment chosen: every segment at rest; the group is described as “Mixed”.' },
    { state: 'keyed', shows: 'A choice keyed in time (it holds from a key): the chosen segment’s fill tinted with the key colour at 16%; its row’s name and diamond say it.' },
    { state: 'loading', shows: 'The track of its size with no words in it, not focusable.' },
  ],
  keys: [
    { keys: '← →', does: 'Move to the segment before or after and choose it (wrapping).' },
    { keys: '↑ ↓', does: 'The same.' },
    { keys: 'Home', does: 'Choose the first segment.' },
    { keys: 'End', does: 'Choose the last segment.' },
    { keys: 'Space', does: 'Choose the focused segment (when focus came by ⇥ to one not chosen).' },
    { keys: '↵', does: 'The same.' },
    { keys: 'Esc', does: 'While an arrow is still down: the choice returns to the one it began from, nothing committed.' },
    { keys: '⇥', does: 'Leave the control (one tab stop: the chosen segment, or the first that can be chosen).' },
  ],
  pointer: [
    'Press a segment: choose it.',
    'Rest 350 ms on an icon segment, a cut word or one with `keys`: its name in a tooltip, with the keys; on one that is off, why.',
    'Right click: the row’s or the surface’s menu; never the browser’s.',
  ],
  touch: [
    'The same component: 44 px tall, the words 15 px, the segments 2 px apart. Alone, a short word can leave a segment narrower than 44 px: give it `fill` there.',
    'In a ValueRow.Custom the row puts it on its own line under the name, as wide as the row.',
  ],
  a11y: {
    role: 'radiogroup with radios (the APG Radio Group pattern).',
    name: 'The group by `label`, or in a row by the row’s name; each segment by its words or `name`.',
    says: 'The group’s name, and each segment as a radio, checked or not. `mixed` checks none and describes the group as “Mixed”.',
    notes: [
      'One tab stop (the chosen segment, or the first that can be chosen).',
      'Reduced motion: the fill changes without a transition.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-fill-2',
    '--pu-fill-chosen',
    '--pu-press',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-off',
    '--pu-key-soft',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-weight-label',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-ease-colour',
    '--pu-segmented-inset',
    '--pu-segmented-pad',
  ],
  doDont: [
    { do: 'Use two to five short words of one choice.', dont: 'Squeeze more than five options, or a sentence, into segments: use Select.' },
    { do: 'Keep every segment the same width and the words the same weight.', dont: 'Bold the chosen word or size segments by their words: the neighbours move.' },
    { do: 'Show the chosen segment as one step of fill.', dont: 'Draw a line under or beside the chosen segment.' },
  ],
  size: 10342,
};
