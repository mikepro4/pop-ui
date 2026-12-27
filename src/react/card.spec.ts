import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Card',
  family: 'looking',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Card',
    'PictureState',
    'PictureSlot',
    'CardProps',
    'LiveLimit',
    'useLive',
    'BeforeAfter',
    'BeforeAfterProps',
  ],
  purpose: 'An asset as a card: its picture flat in a well, in its own shape, with a tag on it where there is something to say of it, the name and a line or two of facts under it, a corner badge (a time), selected with a ring all round; at most a few cards play live at once, the rest are stills.',
  anatomy: [
    { part: 'Card', measure: 'A column, 8 px between the well and the foot, 4 px of room round both; as wide as its grid cell' },
    { part: 'Well', measure: '16:10, radius 10, the ink at 3.5% (6% on hover); a container (size)', note: 'Selected: an even 2 px accent ring inside the well’s edge' },
    { part: 'Picture', measure: 'In its own ratio (`ratio`, 16:9 by default), as large as the well allows less 12 px each side, radius 4; flat: no shadow' },
    { part: 'Tag', measure: 'In a top corner of the picture itself, start or end, 6 px in (6% of a picture narrower than 100 px, at least 2; on a low one the middle of its height): 2 × 5 px padding, radius 5, black at 60%, 10.5 px weight 500, white; one line, cut where the picture is narrower', note: 'None is drawn on a picture under 28 px wide or 17 px tall; the card still says it' },
    { part: 'Badge', measure: 'The bottom end corner, 8 px in: 2 × 5 px padding, radius 5, black at 60%, 10.5 px weight 500, tabular, white' },
    { part: 'Foot', measure: 'Padding 0 2 0 4 px: the name at 12.5 px weight 550 in ink 1 and a line or two of facts at 11 px in ink 3, each cut (of two facts on one line, the first alone); at the end `actions`, or the ⋯ (24 px) of its menu, hidden until hover, focus or an open menu but always holding its room; under touch always shown; with neither (`menu` false and no `actions`) the words have that room, and the foot is as tall as ever' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// MenuEntry: see Menu.
// RenderProp: see Value.

/** Draws a card of one thing. */
export function Card(props: CardProps): JSX.Element;

/** What a picture is told: live (it may play) and near (within 240 px of the view: worth drawing a still). */
export type PictureState = {
  live: boolean;
  near: boolean;
};

/** A picture: drawn as it is, or drawn from what it is told. */
export type PictureSlot = ReactNode | ((state: PictureState) => ReactNode);

export type CardProps = {
  name: string;
  /** One line under the name: "Film · 16:9 · 6 scenes · 2 h". Or two facts, with a dot between them: where there is no room
   *  the first gives way, and the last stands whole: ["Office tour, second cut", "2 h ago"]. */
  facts?: string | readonly [first: string, last: string];
  /** A second line, under that one: "Edited 2 h ago"; or two facts, as above. */
  moreFacts?: string | readonly [first: string, last: string];
  picture: PictureSlot;
  /** Width over height of the asset. Default 16 / 9. */
  ratio?: number;
  /** In the well's corner: a duration. */
  badge?: ReactNode;
  /** A word or two in a top corner of the picture, on a ground of its own: "Draft". It stays on the picture whatever its shape,
   *  cut where that is narrow; without a picture (loading, failed) there is none. */
  tag?: ReactNode;
  /** The corner its tag stands in. Default start. */
  tagAt?: 'start' | 'end';
  selected?: boolean;
  /** A press, or ↵ (and Space: a lone card's press is a button). */
  onOpen?(): void;
  /** Its details or a large look: a line of its menu. */
  onDetails?(): void;
  /** F2, and the menu's Rename line (a double-click on the name opens the card once; it does not rename). */
  onRename?(): void;
  /** Its menu after its own lines (Open, Details, Rename); false for none of its own (a provider's registry answers). */
  menu?: readonly MenuEntry[] | false;
  /** At the foot's end, shown on hover and focus. Default: the ⋯ that opens its menu. \`false\`: none, and the words have
   *  their room. */
  actions?: ReactNode;
  loading?: boolean;
  /** The picture could not be drawn: the reason, shown in the well. */
  failed?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
  /** Another element drawn as the card's press: render={<a href="/films/12" />}. */
  render?: RenderProp<{
    selected: boolean;
    live: boolean;
  }>;
};

/** The budget of live pictures for everything inside: at most \`most\` (default 3) play at once; the rest are stills.
 *  While a menu, a list or a popover of POP UI's is open over the page, none under it begins. */
export function LiveLimit(props: {
  most?: number;
  children?: ReactNode;
}): JSX.Element;

/**
 * For a picture of the consumer's own: whether it may play now, and whether it is near the view. \`wanted\` asks to be
 * live while true (a person is on it); once asked it stays among the recently asked until it is no longer near.
 * With \`alone\` (under a finger) its ask takes every other picture out of the budget; with \`near\`, the part says how
 * near it is rather than having it watched; with \`keep: false\` it leaves the budget as soon as it is no longer wanted.
 * Give \`ref\` to the picture's element either way: under a layer of POP UI's (a menu, a select's list, a popover) that is
 * open over it, it does not begin, and what still wants to play then asks as the layer closes. Outside a LiveLimit, and under reduced motion, \`live\` is always false.
 */
export function useLive(wanted: boolean, options?: {
  alone?: boolean;
  near?: boolean;
  keep?: boolean;
}): PictureState & {
  ref: (element: HTMLElement | null) => void;
};

/** Two pictures of one thing, before and after, and the line between them that a person moves. */
export function BeforeAfter(props: BeforeAfterProps): JSX.Element;

export type BeforeAfterProps = {
  /** The thing without what is shown, and with it: a picture each (an \`img\`, a canvas, anything), drawn over the whole of it. */
  before: ReactNode;
  after: ReactNode;
  /** What it is of, for a screen reader: "Glow". */
  label?: string;
  /** How much of it is before, from its start: 0 to 1. Left out, it keeps that itself, from \`defaultShare\`. */
  share?: number;
  /** Default 0.5; with \`follow\` 0, which is the thing as it is after, whole. */
  defaultShare?: number;
  /** As the line moves, at most once a frame. Not told of a line that follows the pointer. */
  onShare?(share: number): void;
  /** On a tile or a card, whose press is its own: no handle. The line is under a mouse or a pen while that is over it, and
   *  goes back as it leaves. */
  follow?: boolean;
  ref?: Ref<HTMLDivElement>;
};`,
  contract: [
    'The picture is the consumer’s. A function picture is told { live, near }: live is true for at most `most` cards at once inside a LiveLimit (3 by default; the card under the pointer or with focus first, then the most recently asked), near for a card within 240 px of the view. Outside a LiveLimit nothing is live. While a menu, a select’s list or a popover of POP UI’s is open over the cards none under it begins to play; one that still wants to does as it closes.',
    'A press, ↵ or Space calls onOpen; the second click of a double-click does nothing more. onDetails is a line of its menu; F2 calls onRename.',
    'Its menu, on a right click, ⇧ F10 or the ⋯, holds Open, Details and Rename, each where you give its handler, then the lines of `menu`; with menu={false} it has none of its own.',
    'The picture lies flat in its well: no shadow under it in any state. Shadows are for what floats.',
    'The tag lies wholly on the picture, whatever its ratio, in the corner `tagAt` says as the page reads, and over all that the picture stacks in itself. It has a ground of its own, so that it is read on a white picture as on a black one.',
    'Selected is an even 2 px accent ring inside the well’s edge, never a line along one side; nothing moves between states (the ⋯ keeps its room while hidden).',
    'Two facts given for one line, [first, last], stand there with a dot between them: where the card is narrow the first gives way, and the last stands whole.',
    'The name, each line of facts and the tag are one line, cut with an ellipsis; the whole name is in the card’s accessible name, the rest in its description. The tooltip shows only where one is cut: the name with the facts, else what is cut alone.',
    'BeforeAfter, for a picture that compares two: the line between `before` and `after` goes where it is pressed or dragged, and by ← → one per cent (⇧ ten), PageUp and PageDown ten, Home and End to the ends. With `follow` it has no handle, follows the pointer over a card and leaves the press to it.',
    'Never: draws, fetches or plays anything itself; plays more pictures than its LiveLimit allows.',
  ],
  states: [
    { state: 'rest', shows: 'The well with the still, the name and facts; the ⋯ hidden.' },
    { state: 'hover', shows: 'The well at 6% in 140 ms, the ⋯ shown; the picture live when the budget allows.' },
    { state: 'pressed', shows: 'The well gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring 2 px outside the well (inside the card’s box), apart from selected’s ring inside it; the ⋯ shown; live as on hover.' },
    { state: 'disabled', shows: 'At 40%, the reason in its tooltip; no press.' },
    { state: 'loading', shows: 'The well breathing, a skeleton line for the name, for the facts and for a second line of them where there is one; no badge, no tag; no press.' },
    { state: 'error', shows: 'The picture could not be drawn: a 6 px danger dot and the words of `failed` in 11 px ink 3 in the well’s middle, and no tag; the name and facts stand, and it still opens.' },
    { state: 'live', shows: 'The picture playing (data-live), while its LiveLimit allows.' },
  ],
  keys: [
    { keys: '↵', does: 'Open it.' },
    { keys: 'Space', does: 'Open it.' },
    { keys: 'F2', does: 'Rename it, where you give onRename.' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press: open. Rest: live, and the ⋯ appears.',
    'Press the ⋯: its menu.',
    'Right click: its menu, never the browser’s.',
  ],
  touch: [
    'The same card: a tap opens; the ⋯ is always shown, 44 px; a long press opens its menu as a sheet of lines; live only for the card last tapped (no hover).',
  ],
  a11y: {
    role: 'An article holding a button (the card’s press; another element with `render`) named by the name; the ⋯ a button with its menu, not a stop of ⇥, as ⇧ F10 opens the same.',
    name: 'The name; the tag, the facts, and the reason it is off, as its description.',
    says: 'Nothing of its own. While `loading` its press is aria-busy.',
    notes: [
      'The picture is aria-hidden; the card’s name says what it is.',
      'Reduced motion: nothing plays live; stills only.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-type-sm',
    '--pu-radius-xl',
    '--pu-radius-sm',
    '--pu-radius-md',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-duration-pulse',
    '--pu-focus-ring',
    '--pu-over-ground',
    '--pu-over-ink',
    '--pu-card-well',
    '--pu-card-well-hover',
    '--pu-card-ratio',
    '--pu-card-inset',
    '--pu-card-name',
    '--pu-card-badge',
    '--pu-card-selected',
    '--pu-card-near',
    '--pu-card-asset',
    '--pu-card-room',
  ],
  doDont: [
    { do: 'Lay the picture flat in its well.', dont: 'Put a shadow under an asset’s picture.' },
    { do: 'Keep a tag to a word or two: “Draft”, “Shared”.', dont: 'Say in it what is wrong with the picture: that is `failed`, in its place.' },
    { do: 'Let a few pictures play, the rest stills.', dont: 'Play every card of a grid at once: the page runs out of graphics memory.' },
    { do: 'Keep the ⋯’s room while it is hidden.', dont: 'Let the name widen and shrink as the ⋯ comes and goes.' },
  ],
  size: 32356,
};
