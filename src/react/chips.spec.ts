import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Chips',
  family: 'values',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Chips',
    'ChipOption',
    'ChipsBaseProps',
    'ChipsProps',
    'LISTS_MESSAGES',
    'ListsMessages',
  ],
  purpose: 'Several choices at once as small pills that wrap (or one row that scrolls): kinds to filter by, features to turn on, places to narrow a list to. One may be chosen, or several. Each chip’s word stands in the middle of its pill; a count hangs off it. Up to about eight; past that, a Select.',
  anatomy: [
    { part: 'Group', measure: 'Chips 4 px apart, wrapping onto as many rows as they need (touch 8 px apart); or one row that scrolls sideways with a 16 px fade at its end (scroll)' },
    { part: 'Chip', measure: '--pu-control-sm tall (24 compact, 32 comfortable, 44 touch); padding 8 px each side (12 comfortable, 16 touch), equal, and more on both where a count has several figures; radius --pu-radius-control as a superellipse; the fill 1 (4%)' },
    { part: 'Word', measure: '12 px weight 500 in ink 2, ink 1 when chosen or hovered; one line; the same weight chosen or not' },
    { part: 'Icon', measure: '12 px before the word, 6 px from it; an icon alone carries its name' },
    { part: 'Count', measure: '9 px weight 600, tabular, ink 3, hung at the chip’s top end out of the flow, so the word stays centred; with counts="inline" 11 px, after the word' },
    { part: 'Chosen', measure: 'The fill chosen (14%) with the word in ink 1; with a hue, the hue at 18% and an even hairline ring of the hue all round' },
  ],
  api: `import type { JSX, ReactElement, ReactNode, Ref } from 'react';
// IconComponent: see Icons.
// KindHue: see Timeline.
// Commit: see useValue.
// Controlled: see Value.

export function Chips<T extends string = string>(props: ChipsProps<T>): JSX.Element;

export type ChipOption<T extends string = string> = {
  value: T;
  /** Words, or nothing when the icon says it (then give \`name\`). */
  label?: ReactNode;
  icon?: IconComponent | ReactElement;
  /** Its name when the label is not words. */
  name?: string;
  /** The heading it stands under, in words: written, quiet, before the first of those that share it (among chips that wrap,
   *  over them), and heard with each of them. Give them one after another. */
  under?: string;
  /** Hung off the word's top end: how many it stands for. */
  count?: number;
  /** A kind's hue: the chosen chip tinted in it. */
  hue?: KindHue;
  /** With \`multiple\`: some of the things chosen have it and some do not. Leave it out of the value; a press adds it. */
  mixed?: boolean;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type ChipsBaseProps<T extends string = string> = {
  /** Names the group for readers and is the commit's label: "Kinds". Not shown. In a ValueRow.Custom the row's name is
   *  what a reader hears. */
  label: string;
  /** Up to about eight: a Select suits more. */
  options: readonly ChipOption<T>[];
  /** One row that scrolls sideways instead of wrapping. */
  scroll?: boolean;
  /** Where the counts stand: hung off the top end of the word, out of its line, so the word is in the middle of its chip
   *  (the default); or in line after the word, where they have more figures than a corner holds. */
  counts?: 'corner' | 'inline';
  /** How a count is written: "2,839", "133k". Default: its figures alone. A reader hears the number itself. */
  writeCount?(count: number): string;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** Options still coming: drawn as that many still wells. */
  loading?: number;
  /** Adds hidden inputs to a form, one for each chosen value. */
  name?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type ChipsProps<T extends string = string> = ChipsBaseProps<T> & (({
  multiple?: false;
  /** A press on the chosen chip clears the choice. */
  clearable?: boolean;
  /** The chip the arrows have reached while one is held; the commit comes at its release. */
  onInput?(value: T | null, gesture: string): void;
  onCommit(commit: Commit<T | null>): void;
  /** Esc during arrows still held, or the part going away under them: put back \`from\`. */
  onCancel?(from: T | null, gesture: string): void;
} & Controlled<T | null>) | ({
  multiple: true;
  onCommit(commit: Commit<readonly T[]>): void;
} & Controlled<readonly T[]>));

export const LISTS_MESSAGES: ListsMessages;

export type ListsMessages = {
  /** A chip with its count, as a reader hears it: "Text, 12". */
  counted: (name: string, count: number) => string;
  /** A chip that only some of the things chosen have. */
  some: string;
  /** The grip's name, and the label of the commit that puts an item (or, by the list's name, several) in order. */
  reorder: (name: string) => string;
  /** Said after a move: "Light 2 moved to 1 of 4". */
  movedTo: (name: string, place: number, of: number) => string;
  /** The button of an item's menu. */
  more: (name: string) => string;
  /** The last line of an item's menu. */
  remove: string;
  /** An item's state as a reader hears it after its name. */
  marks: Readonly<Record<'chosen' | 'off' | 'keyed', string>>;
};`,
  example: `function KindFilter() {
  const [kinds, setKinds] = useState<readonly ('text' | 'shape' | 'picture')[]>([]);
  return (
    <Chips label="Kinds" multiple value={kinds}
      options={[
        { value: 'text', label: 'Text', count: 12, hue: 1 },
        { value: 'shape', label: 'Shapes', count: 3, hue: 5 },
        { value: 'picture', label: 'Pictures', count: 4, hue: 4 },
      ]}
      onCommit={(c) => setKinds(c.value)} />
  );
}`,
  contract: [
    'A press is one commit ({ value, from, gesture: "set:n", label }): with one choice the chip pressed becomes the value (with clearable, pressing the chosen chip gives null); with several, the chip pressed is added or taken out. A press that changes nothing commits nothing.',
    'Whether the choice is a step of history is the consumer’s: a filter reads c.value and keeps no history; a value of a thing (its features) records the commit.',
    'One choice: the arrows move focus and the choice together (the radio group pattern): each step is an onInput, with one commit when the last arrow is let go. Several: the arrows move focus only; Space or ↵ turns the focused chip on or off.',
    'The word stands in the middle of its pill with equal padding; the count hangs off its top end and takes no room; nothing about a chip moves when it is chosen (no bold, no width change).',
    'Colour is rationed: chosen is one step of fill; a hue only when the chips stand for kinds, and then as a tint with an even ring, never a line along an edge.',
    'More than about eight options warns once in development: a Select or a find suits a long list.',
    'Never: a size prop; a chip on two lines; a chosen chip drawn bolder than the rest; a chip that is a button for an act (a Button is).',
  ],
  states: [
    { state: 'rest', shows: 'Chips at the fill 1 with words in ink 2; chosen ones at the fill chosen with words in ink 1.' },
    { state: 'hover', shows: 'One step of fill and the word in ink 1 in 140 ms.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms (a chip is small and alone in its place; its neighbours do not move).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the chip.' },
    { state: 'disabled', shows: 'At 40%, or one chip in the disabled ink; the reason on rest.' },
    { state: 'mixed', shows: 'Several things chosen of which some have a feature: its chip has a 4 px dot before the word, aria-pressed “mixed”, and “some” in its description.' },
    { state: 'loading', shows: 'Chips whose options are coming: wells of a chip’s height in three widths (48, 64 and 80 px), as many as `loading` says.' },
  ],
  keys: [
    { keys: '← →', does: 'The chip before or after (one choice: chosen too).' },
    { keys: '↑ ↓', does: 'The same, across rows of wrapped chips.' },
    { keys: 'Home', does: 'The first chip.' },
    { keys: 'End', does: 'The last chip.' },
    { keys: 'Space', does: 'Turn the focused chip on or off (several), or choose it (one).' },
    { keys: '↵', does: 'The same.' },
    { keys: 'Esc', does: 'With one choice, while an arrow is still down: the choice returns to the one it began from, nothing committed.' },
    { keys: '⇥', does: 'Leave the group (one tab stop).' },
  ],
  pointer: [
    'Press a chip: on or off, one commit.',
    'Rest 350 ms on an icon chip, a cut word or a disabled chip: its name or its reason.',
    'Wheel sideways over a scrolling row: it scrolls; on Windows and Linux a vertical wheel moves it sideways; ⇧ with the wheel does so everywhere.',
    'Right click: the surface’s menu through the registry; never the browser’s.',
  ],
  touch: [
    'The same: 44 px chips 8 px apart, 15 px words; scroll gives the phone’s one-row filter bar, swiped sideways.',
    'A long press on a chip with a reason shows the reason in the long-press sheet.',
  ],
  a11y: {
    role: 'One choice: radiogroup with radios (the APG Radio Group pattern). Several: a group of toggle buttons with aria-pressed.',
    name: 'The group by `label`; each chip by its words or `name`, the count said after (“Text, 12”).',
    says: 'Each chip’s name with its count, “Text, 12”, and whether it is pressed (several) or checked (one). The reason it is off, and “some”, are its description.',
    notes: [
      'One tab stop: the chip the keyboard was last on while it is in the group, else the first chosen, or the first.',
      'Reduced motion: no press scale.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-fill-1',
    '--pu-fill-chosen',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-kind',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-weight-label',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-chips-pad',
    '--pu-chips-gap',
    '--pu-chips-count',
    '--pu-chips-hue',
    '--pu-chips-fade',
    '--pu-chips-some',
    '--pu-chips-digits',
  ],
  doDont: [
    { do: 'Use chips for several at once, or a filter.', dont: 'Use chips for one of two or three words of a value: Segmented holds its width.' },
    { do: 'Hang a count off the word.', dont: 'Put the count in the word’s flow so the word slides off the middle.' },
    { do: 'Tint a kind’s chip in its hue with an even ring.', dont: 'Draw a coloured line under the chosen chip.' },
  ],
  size: 30977,
};
