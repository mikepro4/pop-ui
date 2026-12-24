import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LookTiles',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'LookTiles',
    'LookItem',
    'LookTilesProps',
  ],
  purpose: 'Looks to choose from, each drawn on the person’s own words: StyleTiles whose styles are looks. Rest on one to see it on the label, press to keep it. It ships no look: the items are yours.',
  anatomy: [
    { part: 'Tile', measure: 'StyleTiles’ tile: the picture 16:10, the name under it on one line' },
    { part: 'Picture', measure: 'The words on the look, at the look’s own size, scaled down as a whole to fit; on near-black, and on white for a look made for a light ground, in both themes' },
    { part: 'Head', measure: 'StyleTiles’ search (past 12 looks) and its chips, one for each group that holds a look' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// LabelLook: see Look.
// LookState: see LookStates.
// StyleItem: see StyleTiles.
// StyleTilesProps: see StyleTiles.

export function LookTiles(props: LookTilesProps): JSX.Element;

export type LookItem = StyleItem & {
  look: LabelLook;
};

export type LookTilesProps = Omit<StyleTilesProps<LookItem>, 'render'> & {
  /** Draws the icon a look names. \`iconByName\` draws POP UI's own; without one a look's icon is left out. */
  iconFor?: (name: string) => ReactNode;
  /** Your own drawing of a look, with the words given; \`state\` is always "rest" here. It is laid as the words are: at its own
   *  size, and scaled down where there is no room. Where it answers nothing, the look as Label draws it; null: it is still coming. */
  picture?(look: LabelLook, state: LookState, sample: string, item: LookItem): ReactNode;
};`,
  contract: [
    'It is StyleTiles without `render`: a press is one commit, a press on the chosen one none; resting on a tile or bringing the keyboard to it is an input and leaving without a press a cancel; preview={false} does neither.',
    'Each look is a Label with the words of `sample`, or the look’s name when there are none. It is a picture there: it does not answer the pointer, which is the tile’s.',
    'An icon that a look names is drawn by iconFor (iconByName draws POP UI’s own), and left out without one; a dot is always drawn.',
    'A look that `ground` says is for a light ground stands on white; any other on near-black. For another ground, draw the look yourself in StyleTiles.',
    '`picture(look, state, sample, item)` draws a tile’s picture your own way, laid and scaled as the words are; where it answers nothing it is the Label’s, and null says it is still coming.',
    'Never: ships a look; draws one larger than it is.',
  ],
  states: [
    { state: 'rest', shows: 'Each look on the words, its name under it; the chosen on the accent’s soft fill.' },
    { state: 'hover', shows: 'The tile on the well in 140 ms; with preview the label wears the look.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the tile; previewed as on hover.' },
    { state: 'disabled', shows: 'A look that cannot be used here at 40%, the reason in its tooltip; skipped by the arrows.' },
    { state: 'loading', shows: 'With `loading`, six still tiles of 16:10.' },
  ],
  keys: [
    { keys: '← → ↑ ↓', does: 'With focus on a tile: the one before or after, or in the row above or below, chosen; one commit, at the release. In the search, ↓ goes to the tiles.' },
    { keys: 'Home', does: 'Choose the first tile.' },
    { keys: 'End', does: 'Choose the last tile.' },
    { keys: 'Space', does: 'Choose the focused tile.' },
    { keys: '↵', does: 'The same.' },
    { keys: 'Esc', does: 'Leave without choosing: the preview goes back (onCancel). In the search with something typed: empty it.' },
  ],
  pointer: [
    'Rest on a tile: the label wears it. Press: kept. Leave: back.',
  ],
  touch: [
    'Two a row, tiles at least 44 px tall, 8 apart; a tap shows the look on the label, a second tap keeps it, a tap outside takes it back.',
  ],
  a11y: {
    role: 'A radiogroup of radios (Tiles’), one tab stop; the search a text field over it.',
    name: '`label`; each tile its name, about as its description; the drawn words are aria-hidden.',
    says: 'The count, politely, after the search or the group changes, as StyleTiles does.',
    notes: [
      'The words on a look are decoration there: a look is said by its name.',
    ],
  },
  tokens: [
    '--pu-looks-light',
    '--pu-styletiles-ground',
    '--pu-styletiles-ratio',
    '--pu-styletiles-room',
  ],
  doDont: [
    { do: 'Give the words the person has written as `sample`.', dont: 'Show each look on its own name when there are words to show it on.' },
    { do: 'Name a look for how it looks.', dont: 'Name it after somebody whose buttons look so.' },
  ],
  size: 54406,
};
