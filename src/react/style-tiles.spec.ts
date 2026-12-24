import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'StyleTiles',
  family: 'pictures',
  release: '0.5',
  entry: '/draft',
  exports: [
    'StyleTiles',
    'StyleItem',
    'StyleTilesProps',
  ],
  purpose: 'Text styles chosen by looking: tiles, each drawing a style on the person’s own words, two a row in a panel, three in a wider place; rest to see it on the selection, press to keep it. The styles and how each is drawn are the consumer’s.',
  anatomy: [
    { part: 'Grid', measure: 'Tiles’ grid, by its container: one column under 240 px, two from there, three from 400, 8 px apart (two a row under touch)' },
    { part: 'Tile', measure: 'Tiles’ tile: padding 3, radius 9; the picture 16:10 on a near-black well (#0c0c0e), radius 6, flat; the name under it 11 px in ink 2, centred, one line' },
    { part: 'Sample', measure: 'The style drawn on the words by the consumer’s render, scaled down as a whole to fit the picture with 8 px of room (never cut, never scaled up past 1)' },
    { part: 'Head', measure: 'A search field (past 12 styles by default, or as `search` says); chips scrolling sideways, “All” first, when more than one of the `groups` holds a style' },
    { part: 'More', measure: 'With `more`, a quiet Button at the foot, “All 640” (the count you give), that calls its onOpen' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.

export function StyleTiles<T extends StyleItem = StyleItem>(props: StyleTilesProps<T>): JSX.Element;

export type StyleItem = {
  id: string;
  name: string;
  /** The id of one of \`groups\`. */
  group?: string;
  /** One sentence, in its tooltip. */
  about?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

export type StyleTilesProps<T extends StyleItem = StyleItem> = Controlled<string | null> & ValueEvents<string | null> & {
  label: string;
  items: readonly T[];
  /** The words in this style: your fonts, sizes and colours, on a near-black ground. Nothing while its face is still coming. */
  render(item: T, sample: string): ReactNode;
  /** The words drawn: a person's own. Default: each style's name. */
  sample?: string;
  /** Chips that narrow the tiles to one group. */
  groups?: readonly {
    id: string;
    name: string;
  }[];
  /** A field that finds a style by its name or its group. Default 'auto': past 12 styles. */
  search?: boolean | 'auto';
  /** Resting on a style is an input, and leaving it a cancel. Default true. */
  preview?: boolean;
  /** The name and the sentence over a style that is rested on. false where the preview says enough. Default true. */
  hint?: boolean;
  /** The whole library: a button under the tiles that says how many it holds. */
  more?: {
    count: number;
    onOpen(): void;
  };
  /** The styles are still coming. */
  loading?: boolean;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function Styles({ items, words }: { items: readonly (StyleItem & { family: string; weight: number })[]; words: string }) {
  const [style, setStyle] = useState<string | null>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const worn = items.find((item) => item.id === (trying ?? style));
  return (
    <>
      <p style={{ fontFamily: worn?.family, fontWeight: worn?.weight }}>{words}</p>
      <StyleTiles label="Text style" items={items} sample={words} value={style}
        render={(item, sample) => <span style={{ fontFamily: item.family, fontWeight: item.weight }}>{sample}</span>}
        onInput={(id) => setTrying(id)} onCancel={() => setTrying(null)}
        onCommit={(c) => { setTrying(null); setStyle(c.value); }} />
    </>
  );
}`,
  contract: [
    'It is Tiles with the consumer’s styles: a press on a tile is one commit (gesture "set:n"), a press on the chosen one commits nothing; resting on a tile or bringing the keyboard to it calls onInput(id, "rest:n"), leaving the grid without a press calls onCancel(from), and preview={false} does neither; arrows move the choice as the radio pattern asks, one commit at the release.',
    'Each style is drawn by render(item, sample) on the words of `sample` (each style’s own name when there is none), scaled down as a whole to fit its picture, never cut and never scaled up. While render gives nothing, a face still coming, the tile shows a still bar and can be pressed already.',
    'Search finds the styles whose name or group holds every word typed, case and accents aside; a chip narrows them to one group; nothing found says “No style called “…””.',
    'More calls more.onOpen: the library it opens is yours. The tiles never hold more than you give.',
    'Never: ships a style; draws a name on two lines; puts a shadow under a tile’s picture.',
  ],
  states: [
    { state: 'rest', shows: 'Each style drawn on the words in its well, its name under it; the chosen on the accent’s soft fill.' },
    { state: 'hover', shows: 'The tile on the well in 140 ms; with preview the selection wears it.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the tile; previewed as on hover.' },
    { state: 'disabled', shows: 'A style that cannot be used here at 40%, the reason in its tooltip; skipped by the arrows.' },
    { state: 'loading', shows: 'With `loading`, six skeleton tiles of 16:10.' },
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
    'Rest on a tile: the selection wears it. Press: kept. Leave: back.',
    'Right click a tile: no menu of its own.',
  ],
  touch: [
    'Two a row, tiles at least 44 px tall, 8 apart; a tap shows the style on the selection, a second tap keeps it, a tap outside takes it back.',
  ],
  a11y: {
    role: 'A radiogroup of radios (Tiles’), one tab stop; the search a text field over it, “Search styles”.',
    name: '`label`; each tile its name, about as its description; the drawn sample is aria-hidden.',
    says: 'The count, politely, 300 ms after the search or the group changes (“24 styles”).',
    notes: [
      'The sample is decoration: a style is said by its name.',
    ],
  },
  tokens: [
    '--pu-tiles-gap',
    '--pu-tiles-pad',
    '--pu-tiles-radius',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-type-sm',
    '--pu-focus-ring',
    '--pu-styletiles-ground',
    '--pu-styletiles-ratio',
    '--pu-styletiles-room',
  ],
  doDont: [
    { do: 'Draw each style in itself on the person’s own words.', dont: 'List styles by name in chips or a select.' },
    { do: 'Give a few styles here and the rest through More.', dont: 'Pour a library of thousands into a panel’s tiles.' },
  ],
  size: 48741,
};
