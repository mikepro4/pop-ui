import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Select',
  family: 'values',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Select',
    'SelectOption',
    'SelectEntry',
    'ChoiceMessages',
    'SelectProps',
    'CHOICE_MESSAGES',
  ],
  purpose: 'One choice of four or more, or of long words: a field that shows the chosen option and opens a list over or under it, as wide as its longest line. Resting on an option shows it (input); choosing keeps it (one commit); closing without a choice puts it back. A sheet of options under the touch scope.',
  anatomy: [
    { part: 'Field', measure: '--pu-value-height tall (24 compact, 32 comfortable, 44 touch); the well; radius --pu-radius-control; 7 px in from the start; the chosen option’s words in ink 1, cut with an ellipsis', note: 'The whole well is the button' },
    { part: 'Chevron', measure: '12 px in ink 3, 6 px from the end; it never turns (nothing moves)' },
    { part: 'List', measure: 'Menu’s look: the raised ground, radius 10, 4 px inset, lines 26 px; at least the field’s width, as wide as its longest line with its hint; at most the window less 16 px; at most 12 lines tall, then it scrolls; a line longer than the window is cut' },
    { part: 'Check', measure: 'A 12 px check at the line’s end on the chosen option; its column kept on every line' },
    { part: 'Search', measure: 'Past 12 options: a field as tall as the Select’s own at the list’s top, focused when the list opens (not under a finger); typing filters; “No match” as a quiet line when nothing does' },
    { part: 'Place', measure: 'The list opens so the chosen line lies over the field when there is room (the system’s way on a Mac), else, and always with a search field, under it 4 px away, flipping to fit' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Align, IconLike: see Menu.
// Controlled: see Value.
// ValueEvents: see useValue.

export function Select<T extends string = string>(props: SelectProps<T>): JSX.Element;

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  icon?: IconLike;
  /** Quiet words at the line's end: "Default", a value. */
  hint?: ReactNode;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type SelectEntry<T extends string = string> = SelectOption<T> | {
  type: 'separator';
} | {
  type: 'label';
  label: string;
};

export type ChoiceMessages = {
  /** A Select with nothing chosen. */
  choose: string;
  /** The field at the top of a long list of options. */
  search: string;
  noMatch: string;
  /** The button that empties a field. */
  clear: string;
  /** The button that opens a long text in a larger field. */
  expand: string;
  /** Said as a text comes near its limit. */
  charactersLeft: (left: number) => string;
};

export type SelectProps<T extends string = string> = Controlled<T | null> & ValueEvents<T | null> & {
  /** The accessible name and the commit's label. Not shown unless \`showLabel\`. */
  label: string;
  showLabel?: boolean;
  options: readonly SelectEntry<T>[];
  /** Shown while nothing is chosen. Default messages.choices.choose. */
  placeholder?: string;
  /** A search field at the top: 'auto' (the default) past 12 options. */
  search?: boolean | 'auto';
  /** Resting on an option sends it as input, so the picture shows it before it is chosen. Default true. */
  preview?: boolean;
  align?: Align;
  /** Several things chosen, with different values: no line is ticked, and a choice commits whatever it is. */
  mixed?: boolean;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** The reason the choice is wrong; draws the error ring. */
  error?: string;
  /** A still well; with the list open, lines still coming. */
  loading?: boolean;
  /** Adds a hidden input to a form. */
  name?: string;
  ref?: Ref<HTMLButtonElement>;
};

export const CHOICE_MESSAGES: ChoiceMessages;`,
  example: `const WEIGHTS = [
  { value: '300', label: 'Light' },
  { value: '400', label: 'Regular', hint: 'Default' },
  { value: '500', label: 'Medium' },
  { value: '700', label: 'Bold' },
];

function WeightRow() {
  const [weight, setWeight] = useState<string | null>('500');
  const [shown, setShown] = useState<string | null>(null);
  return (
    <ValueRow.Custom label="Weight" onReset={() => setWeight('400')}>
      <Select label="Weight" value={shown ?? weight} options={WEIGHTS}
        onInput={(v) => setShown(v)} onCancel={() => setShown(null)}
        onCommit={(c) => { setWeight(c.value); setShown(null); }} />
    </ValueRow.Custom>
  );
}`,
  contract: [
    'Opening is not a change. While the list is open, the option under the pointer or the arrows is sent as onInput(value, gesture) when preview is on (the picture wears it); choosing a line is one commit ({ value, from, gesture: "set:n", label }); the pointer leaving the list, or closing without a choice (Esc, a press outside, ⇥), calls onCancel(from) if anything was sent, so the picture puts it back.',
    'Choosing the option already chosen commits nothing, unless `mixed`.',
    'The list is a Menu in look and keys: every line one line, as wide as its longest line with its hint, never narrower than the field; typeahead; Home and End; a disabled line is skipped by the arrows and says its reason on rest. It closes when a scroll takes the field from under it.',
    'It closes at once, and what is seen to go is an inert copy of it (`data-pu-leaving`), which fades for --pu-duration-close. With less motion asked for there is none.',
    'Search (past 12 options by default): typing filters lines by their labels, in any case and without accents; the arrows move among what is left; ↵ chooses the first match when none is in focus.',
    'On a closed, focused field, ↑ and ↓ open the list (they do not change the value: a value changed by a key you cannot see is a surprise).',
    'Under the touch scope the list is a Sheet fitted to its lines (detent fit), titled by label, its lines at least 48 px, the chosen one ticked; a finger does not rest, so a tap chooses.',
    'Never: a native select; a value changed on a closed field by the wheel or a key; a chevron that turns.',
  ],
  states: [
    { state: 'rest', shows: 'The well, the chosen words in ink 1, the chevron in ink 3; the placeholder in ink 3 when nothing is chosen.' },
    { state: 'hover', shows: 'The well one step up in 140 ms.' },
    { state: 'pressed', shows: 'Open: the field holds the hover fill while its list shows (data-state="open").' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the field; in the list, the focused line’s fill.' },
    { state: 'disabled', shows: 'At 40%; a reason given in words shows on rest and is the description.' },
    { state: 'mixed', shows: 'The word Mixed in ink 3; the list opens with no line ticked, and any choice commits.' },
    { state: 'keyed', shows: 'A choice keyed in time: the well tinted with the key colour at 16%.' },
    { state: 'error', shows: 'An even 1 px danger ring; the reason on rest (desk) or as a caption (touch).' },
    { state: 'loading', shows: 'A still well of the field’s size; or, with the list open, five skeleton lines in place of the options.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'On the field: open the list on the chosen line. In the list: the line before or after (preview).' },
    { keys: '↵', does: 'On the field: open. In the list: choose the line.' },
    { keys: 'Space', does: 'On the field: open. In the list: choose the line (not while searching, where it types).' },
    { keys: 'Type', does: 'In the list: the next line that begins with the letters (preview); in the search field: filter.' },
    { keys: 'Home', does: 'The first line.' },
    { keys: 'End', does: 'The last line.' },
    { keys: 'Esc', does: 'Close without choosing and put back what was shown.' },
    { keys: '⇥', does: 'Close without choosing and move on.' },
  ],
  pointer: [
    'Press the field: open; press again: close.',
    'Rest on a line: preview it (onInput); leave the list: back to what was chosen.',
    'Press a line: choose it.',
    'Right click on the field: a ContextMenuProvider’s menu where there is one; never the browser’s. In the list: nothing.',
    'Wheel: scrolls a list taller than 12 lines; never changes the value on a closed field.',
  ],
  touch: [
    'A sheet of options: fitted to its lines, titled, lines of at least 48 px with 15 px words and the tick at the end, why one is off under its word; pulled down to close without a choice.',
    'A search field that stays at the sheet’s top for long lists, in 16 px type; it does not take the focus by itself, which would raise the keyboard.',
  ],
  a11y: {
    role: 'combobox (role combobox on the field, aria-expanded, aria-controls, aria-activedescendant: the APG Select-Only Combobox pattern) and a listbox of options.',
    name: '`label`, joined to the chosen words: “Weight, Medium”.',
    says: 'The field: “Weight, Medium”, whether its list is open (aria-expanded), and the reason as its description. Each option: its words, whether it is the chosen one (aria-selected) and its place (3 of 9).',
    notes: [
      'Focus stays on the field (the Select-Only Combobox): when the list opens the chosen line is the active descendant, and the arrows move it. With a search field that field has the focus, a combobox too; in the sheet the list has it.',
      'Reduced motion: the list appears without scaling.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-key-soft',
    '--pu-danger',
    '--pu-focus-ring',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-ground-raised',
    '--pu-radius-xl',
    '--pu-shadow-float',
    '--pu-menu-row',
    '--pu-menu-min',
    '--pu-icon-sm',
    '--pu-type',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-select-most',
    '--pu-select-pad',
  ],
  doDont: [
    { do: 'Use Select for four or more choices or long words.', dont: 'Use Select for two or three short words: Segmented shows them all.' },
    { do: 'Let resting on an option show it on the picture.', dont: 'Make the person choose, look and come back to try the next one.' },
    { do: 'Keep the list as wide as its longest line.', dont: 'Squeeze the list to the field’s width so a line wraps.' },
  ],
  size: 24380,
};
