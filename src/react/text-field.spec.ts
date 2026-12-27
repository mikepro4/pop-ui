import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'TextField, Textarea',
  family: 'values',
  release: '0.2',
  entry: '/react',
  exports: [
    'TextField',
    'FieldBaseProps',
    'TextFieldProps',
    'TextareaProps',
    'Textarea',
  ],
  purpose: 'Words. A TextField is one line; a Textarea grows from a few lines to about twelve. In an editor’s row a long text opens beside the panel in a larger field, so the row never grows. Typing is input; ↵ (⌘ ↵ in a Textarea), ⇥ or leaving keeps it as one commit; Esc puts it back.',
  anatomy: [
    { part: 'Field', measure: '--pu-value-height tall (24 compact, 32 comfortable, 44 touch); the well; radius --pu-radius-control; 7 px in at each side', note: 'The width its container gives; it never grows with its text' },
    { part: 'Text', measure: '12 px in ink 1 (comfortable 15, touch 16 so a phone never zooms); the placeholder in ink 3' },
    { part: 'Icon', measure: 'Optional, before the text: 12 px in ink 3, 7 px in, the text 6 px after it' },
    { part: 'Trailing', measure: 'Optional, at the end: a unit or a count in 11 px in ink 3; with `clearable`, a 20 px clear button while there is text' },
    { part: 'Expand', measure: 'In a row, or with `expand`, when the text is longer than the field: a 20 px IconButton at its end, seen on hover and focus (always under a finger); it opens the larger field beside the panel' },
    { part: 'Beside the panel', measure: 'A Popover 320 px wide on the side of the panel with more of the window, 8 px from it, with the same text in 3 to 12 lines' },
    { part: 'Textarea', measure: 'At least 3 lines (rows), growing with its text to 12 lines, then it scrolls; 7 px padding; the same well; the browser’s resize grip only when grow is 0; with maxLength, the characters left in its corner' },
    { part: 'Label, hint, error', measure: 'Outside a row (a form): the label 12 px weight 500 in ink 2 above, 4 px away; a hint or the error 11 px under, 4 px away (touch 13 px)' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.
// IconLike: see Menu.

export function TextField(props: TextFieldProps): JSX.Element;

export type FieldBaseProps = Controlled<string> & ValueEvents<string> & {
  /** The accessible name and the commit's label. Shown above the field when \`showLabel\`. */
  label: string;
  /** Default false: in a row the row's name is the label; a form sets it. */
  showLabel?: boolean;
  placeholder?: string;
  hint?: ReactNode;
  /** What is wrong, in words: the danger ring, and the words under the field. */
  error?: string;
  maxLength?: number;
  /** true, or the reason as words (then it stays focusable and can be read, the reason shown on rest). */
  disabled?: boolean | string;
  loading?: boolean;
  /** Several chosen with different words: "Mixed" as the placeholder until typed. */
  mixed?: boolean;
  name?: string;
  id?: string;
  autoComplete?: string;
  spellCheck?: boolean;
};

export type TextFieldProps = FieldBaseProps & {
  type?: 'text' | 'search' | 'email' | 'url' | 'password';
  icon?: IconLike;
  /** At the end: a unit, a count. */
  trailing?: ReactNode;
  /** A clear button at the end while there is text. */
  clearable?: boolean;
  /**
   * A long text opens beside the panel in a larger field (its button, or ⇧ ↵). There ⌘ ↵, ⇥, a press outside and the
   * sheet's Done keep the text, and Esc closes it with the typing still open; under a finger Esc keeps the text too.
   * Default true inside a ValueRow.Custom, false elsewhere. Never for a password, whatever is given.
   */
  expand?: boolean;
  /**
   * ↵ pressed in the field, with its text: after the commit, where there is one, and never for the ↵ that ends a word an
   * input method is composing. Not in the larger field, nor again for a key held down; ⌘ ↵ (Ctrl ↵) goes on to your own keys.
   */
  onEnter?(value: string): void;
  ref?: Ref<HTMLInputElement>;
};

export type TextareaProps = FieldBaseProps & {
  /** Lines shown at first. Default 3. */
  rows?: number;
  /** Grows with its text up to this many lines. Default 12; 0 keeps \`rows\`, with a grip to resize it. */
  grow?: number;
  /** Shows how many characters are left when \`maxLength\` is set. Default true. */
  count?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function Textarea(props: TextareaProps): JSX.Element;`,
  contract: [
    'A typing session is a gesture: from the first change to ↵ (TextField), ⌘ ↵ (Textarea), ⇥, leaving the field or a press on anything else. Each change of the text is onInput(text, gesture); the end is one commit ({ value, from, gesture: "type:n", label }) when the text differs from what it was; typed back to that, it is told as onCancel.',
    'Esc puts the text back as it was, calls onCancel(from) if any input was sent, and leaves the field in a row; in a form it stays, with its text selected, and with nothing typed Esc is left to what is round it. One Esc does one thing: inside an open larger field it closes that field first, keeping what was typed in the session.',
    'Emptied by the application while it is typed in (a message sent by a key of its own, and the keyboard stays), the field is empty and the typing over: nothing is told of that, and neither ↵ nor leaving keeps what was typed. Any other text given meanwhile is drawn once the typing ends; an application that writes into the field by itself calls `keepEdits()` first.',
    'onEnter(value) of a TextField is told of ↵ with the text in the field, after the commit where there is one: to add what was typed, to go on to the next field. Never of the ↵ that ends a word being composed, of a key held down, or of ↵ in the larger field; ⌘ ↵ goes on to the application’s own keys.',
    '↵ in a Textarea is a new line; ⌘ ↵ keeps. ⇧ ↵ in a TextField with expand opens the larger field. ↵ in a TextField inside a form also sends the form.',
    'The larger field beside the panel is the same session: the row’s field shows the text as it changes, and the commit happens once: at ⌘ ↵, ⇥, a press outside or the sheet’s Done. Esc closes it and the typing goes on in the row’s field; under a finger it keeps the text.',
    'Typing in a field takes every key it needs: the application’s single-letter keys and Space never fire while a field has focus; ⌘ Z inside a field is the browser’s undo of the typing, and passes on to the application when nothing is typed.',
    'A right click in a field opens POP UI’s text menu: Cut, Copy, Paste, Select all, then its row’s lines; inside a context-menu provider the registry draws it. Never the browser’s.',
    'IME composition is never cut: no input, commit or Esc handling while a composition is open.',
    'Never: a field that grows its row or panel; an error read out on every key (it is said once, when it appears); a size prop.',
  ],
  states: [
    { state: 'rest', shows: 'The well, the text in ink 1 or the placeholder in ink 3.' },
    { state: 'hover', shows: 'The well one step up in 140 ms; the text cursor; the expand button appears when the text is cut.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the field; the well at the hover fill; a TextField’s text selected when focus came by ⇥.' },
    { state: 'disabled', shows: 'At 40%, the text not selectable; with a reason it can still be read and selected, and the reason shows on rest.' },
    { state: 'mixed', shows: 'The placeholder says Mixed in ink 3; any text typed is committed, and is yours to give to every thing chosen.' },
    { state: 'keyed', shows: 'Words keyed in time (they change at a key): the well tinted with the key colour at 16%.' },
    { state: 'error', shows: 'An even 1 px danger ring; the words under the field in a form (11 px, 13 under touch), in its tooltip in a row, with a caption under a finger; always its description.' },
    { state: 'loading', shows: 'An empty well of the field’s size; not focusable.' },
  ],
  keys: [
    { keys: '↵', does: 'TextField: keep the text (one commit), stay focused with it selected. Textarea: a new line.' },
    { keys: '⌘ ↵', does: 'Textarea and the larger field: keep the text. In a TextField too, and the key goes on to the application.' },
    { keys: '⇧ ↵', does: 'TextField with expand: open the larger field beside the panel.' },
    { keys: '⇥', does: 'Keep, and go to the next control.' },
    { keys: 'Esc', does: 'Put the text back, and in a row leave the field (in the larger field: close it first).' },
    { keys: '⌘ Z', does: 'The field’s own undo while something is typed; else the application’s.' },
    { keys: '⇧ ⌘ Z', does: 'The field’s own redo, as ⌘ Y away from a Mac; else the application’s.' },
    { keys: '⌘ Y', does: 'Away from a Mac: redo.' },
    { keys: '⌘ V', does: 'Paste. With ⌘ X, ⌘ C and ⌘ A it stays the text’s and never reaches the application.' },
    { keys: '⇧ F10', does: 'The text menu: Cut, Copy, Paste, Select all, then its row’s lines.' },
  ],
  pointer: [
    'Press: focus and place the caret; a double press selects a word, a triple the line.',
    'Press the expand button: the larger field beside the panel.',
    'Press the clear button: empty the field (input; the commit comes when the typing ends).',
    'Right click in the text: the text menu; never the browser’s.',
  ],
  touch: [
    'The same component with 16 px type so the phone does not zoom, 44 px tall; a Textarea at least 88 px.',
    'The larger field is a Sheet at its full height with the keyboard in it; Done keeps.',
    'A long press is the system’s text selection (the loupe), not POP UI’s menu: inside a field the system’s handles and its own bar of Cut, Copy and Paste are kept, since they place the caret, which no menu can.',
  ],
  a11y: {
    role: 'A native input of its `type` (a textbox, a searchbox) or a native textarea.',
    name: '`label`: by its visible label element with showLabel, else as aria-label; in a row, the row’s name by aria-labelledby.',
    says: 'Its name and its text. An error is said once in a polite live region when it appears, and kept as the description. In a Textarea with maxLength “12 characters left” is said when 20 or fewer remain, 700 ms after the typing pauses.',
    notes: [
      'aria-invalid with the error; aria-busy while loading; aria-keyshortcuts for ⇧ ↵ where the larger field may open.',
      'Reduced motion: the larger field appears without scaling.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-key-soft',
    '--pu-danger',
    '--pu-focus-ring',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-field',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-field-pad',
    '--pu-field-beside',
    '--pu-field-lines',
  ],
  doDont: [
    { do: 'Keep a row’s field one line and open long text beside the panel.', dont: 'Let a field grow its row and push every row under it down.' },
    { do: 'Commit once when typing ends.', dont: 'Send a command on every key.' },
    { do: 'Use 16 px type in fields under a finger.', dont: 'Ship a 12 px field to a phone: Safari zooms the page into it.' },
  ],
  size: 41149,
};
