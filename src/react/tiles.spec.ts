import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Tiles',
  family: 'looking',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Tiles',
    'TileItem',
    'TilesProps',
    'TileState',
  ],
  purpose: 'A choice seen better than read: a few pictures, each with its name under it, one of them chosen; four a row from 252 px of room, three under it. Resting on one can show it before it is chosen.',
  anatomy: [
    { part: 'Grid', measure: 'Equal columns 6 px apart: four from 252 px of container, three under it (a container query), two under the touch scope' },
    { part: 'Tile', measure: 'Padding 3 px, radius 9, no ground at rest; the picture then the name, 4 px between' },
    { part: 'Picture', measure: 'Its ratio (`ratio`, 4:3 by default), radius 6, on the well; the consumer’s picture fills it; no shadow under it' },
    { part: 'Name', measure: '11 px in ink 2, centred, one line, cut with an ellipsis (the whole name in its tooltip)', note: 'Chosen: ink 1' },
    { part: 'Chosen', measure: 'The whole tile on the accent soft fill; nothing moves' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.

export function Tiles(props: TilesProps): JSX.Element;

export type TileItem = {
  id: string;
  name: string;
  /** The consumer's picture: a still, a swatch, a word drawn in its style; or drawn from what the tile is told. */
  picture?: ReactNode | ((state: TileState) => ReactNode);
  about?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

/**
 * The value contract, as every value part keeps it. A store that applies a commit later than the next frame (a tick, a
 * round trip) wraps Tiles in \`<HoldCommits>\`: then a second press or arrow begins where the first ended. Outside it,
 * Tiles follows the value it is given, at once.
 */
export type TilesProps = Controlled<string> & ValueEvents<string> & {
  items: readonly TileItem[];
  label: string;
  /** Fixed columns; default by the container (4 from 252 px, 3 under, 2 under the touch scope). */
  columns?: number;
  /** Width over height of the pictures. Default 4 / 3. */
  ratio?: number;
  /** Rest previews: onInput on rest or focus, onCancel on leaving without a press. */
  preview?: boolean;
  /** The name and the sentence shown over a tile that is rested on. false where they are told elsewhere: a reader still hears
   *  the sentence. */
  hint?: boolean;
  /** Tiles still coming: drawn as that many skeleton tiles. */
  loading?: number;
  ref?: Ref<HTMLDivElement>;
};

/** What a tile's picture is told. */
export type TileState = {
  /** Any part of the tile is in view. */
  seen: boolean;
  /** The pointer rests on it, or it has the focus. */
  resting: boolean;
  chosen: boolean;
};`,
  example: `function Looks({ value, onCommit }: { value: string; onCommit: (c: Commit<string>) => void }) {
  return (
    <Tiles label="Look" value={value} onCommit={onCommit} items={[
      { id: 'paper', name: 'Paper', picture: <img src="/grounds/paper.jpg" alt="" /> },
      { id: 'linen', name: 'Linen', picture: <img src="/grounds/linen.jpg" alt="" /> },
      { id: 'slate', name: 'Slate', picture: <img src="/grounds/slate.jpg" alt="" /> },
    ]} />
  );
}`,
  contract: [
    'A press on a tile is one commit: onCommit({ value: id, from: the value before, gesture: "set:n", label }). A press on the chosen tile commits nothing.',
    'The arrows move the choice as the radio pattern asks: each step calls onInput and the release commits once (gesture "key:n"), so a held arrow, or two held together, is one commit.',
    'With preview, moving the pointer onto a tile, or bringing the keyboard to it, calls onInput(id, "rest:n"), but not for the chosen one; leaving the grid without a press calls onCancel(from, gesture); a press commits under the same gesture.',
    'Controlled first: value, or defaultValue.',
    'The pictures are the consumer’s; a tile without one shows its name in the well as well as under it.',
    'Never: a shadow under a picture; a tile that changes size when chosen; names on two lines.',
  ],
  states: [
    { state: 'rest', shows: 'Pictures in their wells, names in ink 2.' },
    { state: 'hover', shows: 'The tile on the well in 140 ms; with preview, the consumer shows it.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the tile.' },
    { state: 'disabled', shows: 'At 40%, the reason in its tooltip; skipped by the arrows.' },
    { state: 'loading', shows: 'Skeleton tiles of the picture’s ratio.' },
    { state: 'previewing', shows: 'With preview, the tile under the pointer or focus shown by the consumer; nothing in the tile itself changes but its hover.' },
  ],
  keys: [
    { keys: '← → ↑ ↓', does: 'With focus on a tile: the one before or after (round from the last to the first), or in the row above or below, chosen. One commit, at the release.' },
    { keys: 'Home', does: 'Choose the first tile.' },
    { keys: 'End', does: 'Choose the last tile.' },
    { keys: 'Space', does: 'Choose the focused tile.' },
    { keys: '↵', does: 'The same.' },
    { keys: 'Esc', does: 'Take back a held arrow’s steps; with preview, leave without choosing (onCancel).' },
  ],
  pointer: [
    'Press: choose. Rest: its name and about in a tooltip (none with hint={false}); with preview, shown.',
    'Right click: no menu of its own.',
  ],
  touch: [
    'The same component: tiles at least 44 px tall, two a row, 8 px apart; with preview, a tap shows, a second tap chooses, and a tap outside takes the preview back.',
  ],
  a11y: {
    role: 'A radiogroup of radios (the APG Radio Group pattern, one tab stop), aria-checked on the chosen one.',
    name: '`label`; each tile its name, with about and the reason it is off as its description.',
    says: 'Nothing of its own beyond each radio’s name and state.',
    notes: [
      'A picture’s own words join its tile’s name: give an img an empty alt.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-type-sm',
    '--pu-radius-lg',
    '--pu-radius-sm',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-focus-ring',
    '--pu-tiles-gap',
    '--pu-tiles-pad',
    '--pu-tiles-radius',
    '--pu-tiles-picture-radius',
    '--pu-tiles-ratio',
    '--pu-tiles-cols',
  ],
  doDont: [
    { do: 'Use Tiles when a picture says it better than a word (a look, a form, a style).', dont: 'Use Tiles for two or three short words: that is a Segmented.' },
    { do: 'Lay a picture flat in its well.', dont: 'Put a shadow under it.' },
  ],
  size: 10182,
};
