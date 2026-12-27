import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'TextInPlace',
  family: 'canvas',
  release: '0.2',
  entry: '/react',
  exports: [
    'TextInPlace',
    'TextInPlaceProps',
  ],
  purpose: 'Words typed on the picture where they stand, in their own type: at the size, the turn and the line breaks they are drawn with, at every zoom, so nothing moves as typing begins or ends. One typing is one commit, and no way out of it loses a word.',
  anatomy: [
    { part: 'Words', measure: 'Laid out in the frame’s units in the style you give, as wide as `box`, and drawn at the picture’s scale; they begin at the top of the box and grow down', note: 'With `oneLine` as wide as the line, which grows to the side it is set from: right from a left edge, both ways from the middle' },
    { part: 'Line', measure: '1 px round the words at every zoom in --pu-canvas-select, with half a pixel of dark: it is the ring of the keyboard, which is always here' },
    { part: 'Caret', measure: 'In --pu-canvas-select; as the picture’s scale goes down it is drawn thinner with the words' },
    { part: 'Placeholder', measure: 'In the words’ own type at half their strength, while there are none' },
  ],
  api: `import type { CSSProperties, JSX } from 'react';
// Box, Size: see Hit-test interface.
// ValueEvents: see useValue.

/** Words typed on a picture where they stand, inside its \`CanvasView\`: draw it while they are typed, in place of your own. */
export function TextInPlace(props: TextInPlaceProps): JSX.Element;

export type TextInPlaceProps = ValueEvents<string> & {
  /** The box the words stand in, in the frame's units, with its turn: they begin at its top, and a line breaks at its width. */
  box: Box;
  /** The words. */
  value: string;
  /** How you set them on the picture: the font, the lines, the colour, the alignment. A length is in the frame's units. */
  style?: CSSProperties;
  /** Typing is over, however it was left, and the words are kept: take this away, and draw them yourself again. */
  onClose(): void;
  /** What the words are, for who hears it; and what the commit is called. */
  label: string;
  /** One line that is never broken, and ↵ ends it. Without it ↵ begins a new line, and ⌘ ↵ ends. */
  oneLine?: boolean;
  /** How large the words are, in the frame's units: as it opens, and whenever that changes. For a box that grows with them. */
  onSize?(size: Size): void;
  /** Stands there while there are no words. */
  placeholder?: string;
  maxLength?: number;
  spellCheck?: boolean;
};`,
  contract: [
    'It is drawn while the words are typed, and only then: a SelectionBox’s onOpen says when to begin (a double-click on what is chosen, or ↵), onClose when to end. Meanwhile leave out your own drawing of the words, and the box round them (`selected={[]}`).',
    'It opens with the keyboard in it and every word chosen: what is typed first takes their place; an arrow key goes to an end of them.',
    'onInput(text, gesture) as the text changes; one onCommit({ value, from, gesture: "type:n", label }) when it is left with other words; none when the words are what they were (onCancel, if any were told). onClose comes after either, once.',
    'Every way out keeps the words: Esc, ⌘ ↵ (with `oneLine` ↵ as well), ⇥, a press anywhere else, the keyboard gone elsewhere. Nothing typed is thrown away: Undo is the way back. (In a field of a panel Esc puts the text back: there the old value is a glance away, here a paragraph would be lost.)',
    'Ended by a key, the picture has the keyboard again: the arrows move what is chosen there, and ⌘ Z takes the typing back.',
    'The window left for another: what is typed is kept, and the words stay open. Taken away by the application while something is typed: onCancel, and nothing kept.',
    'The view may be zoomed and panned while they are typed: the words go with the picture.',
    'onSize is told the room the words take, not their box: give the box that size if it is to grow with them. The words are laid out as the page lays them, in every browser.',
    'The style is written on the words as it is given: write it once, and give it to your own drawing too.',
    'Never: a panel over the picture to type in; a key of the text’s that reaches the picture or the application’s own keys; the browser’s menu; words that jump as typing begins.',
  ],
  lacks: [
    'It sets no word by itself: one style for all of them, and no bold one among the others.',
    'It does not stay open while a panel is used. A press or a key there ends typing first, so what is set there is set for all the words, never for the letters chosen here.',
    'It never begins at the word that was pressed: a double-click chooses all of them, in a long text too. The next press puts the caret under it, and a double-click then takes a word.',
    '⇥ goes on to the next control, not to the next words of the picture.',
    'It does not set the words from the middle or the foot of their box: they begin at its top. For such words give it a box that begins where they do, from the height `onSize` tells.',
    'It knows no other way to lay words out than the page’s. Where your picture draws them on a canvas or along a path, by breaks and spaces of its own, they may move as typing begins.',
    'It does not mix two people’s typing: while something is typed a new `value` is not drawn, and the commit is the whole text.',
  ],
  states: [
    { state: 'focus', shows: 'The only one it is seen in: the words, all chosen as it opens, with the line round them and the caret.' },
    { state: 'empty', shows: 'The placeholder at half strength, in a room as large as it is; with none, one line as wide as the box.' },
    { state: 'one line', shows: 'With `oneLine`: never broken, wider than its box where it has to be.' },
    { state: 'turned', shows: 'With a turn in `box`: the words, the line and the caret, turned with it.' },
  ],
  keys: [
    { keys: 'Esc', does: 'Ends typing and keeps the words. The picture has the keyboard.' },
    { keys: '⌘ ↵', does: 'The same; with `oneLine`, ↵ too.' },
    { keys: '↵', does: 'A new line.' },
    { keys: '⇥', does: 'Goes on to the next control, and keeps the words.' },
    { keys: '⌘ Z', does: 'Takes back the typing; with nothing typed it is the application’s.' },
    { keys: '⇧ ⌘ Z', does: 'Brings it back, as ⌘ Y away from a Mac; else the application’s.' },
    { keys: '⌘ Y', does: 'Away from a Mac: brings it back.' },
    { keys: '⌘ V', does: 'Pastes. With ⌘ X, ⌘ C and ⌘ A it stays the text’s and never reaches the application.' },
    { keys: '⇧ F10', does: 'The text’s menu: Cut, Copy, Paste, Select all.' },
  ],
  pointer: [
    'A press in the words puts the caret there, a drag chooses, a double-click a word.',
    'A press anywhere else keeps the words and is that press as well: what is under it on the picture is chosen.',
    'Right click: the text’s menu, of the ContextMenuProvider round it or its own; never the browser’s.',
  ],
  touch: [
    'The second tap of a double tap on what is chosen opens it with every word chosen, and the same tap brings the keyboard. The browser moves the page so that the words stand over the keyboard.',
    'With `oneLine` the keyboard’s ↵ says Done. A tap anywhere else keeps the words.',
    'Holding a word is the system’s: its loupe, its handles, its own bar.',
  ],
  a11y: {
    role: 'A multi-line text field (textarea).',
    name: '`label`: what the words are (“Title”).',
    says: 'Its name and its words as it opens; what is typed as in any field. Where a key ended it, the picture’s name.',
    notes: ['The layout the field lies over is the same words once more, hidden from a reader.'],
  },
  tokens: ['--pu-canvas-select', '--pu-canvas-halo', '--pu-selection-line', '--pu-textinplace-*'],
  doDont: [
    { do: 'Give it the very style your picture draws the words with.', dont: 'Set them in the interface’s type while they are typed.' },
    { do: 'Take onCommit as one step of history, named by what the words are.', dont: 'Write every letter to your history.' },
    { do: 'Give `onSize`’s size to a box that grows with its words.', dont: 'Measure the page for it yourself.' },
  ],
  size: 33297,
};
