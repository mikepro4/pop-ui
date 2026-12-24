import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'RestOptions',
  family: 'looking',
  release: '0.3',
  entry: '/draft',
  exports: [
    'RestOptions',
    'RestOption',
    'RestOptionsProps',
    'LookingMessages',
    'LOOKING_MESSAGES',
  ],
  purpose: 'A few whole alternatives as pictures, each with one line of why: resting on one shows it on the consumer’s picture at once, leaving returns it, a press keeps it, Undo this takes it back. For generations to choose from, a redesign’s directions, or a chat’s choices.',
  anatomy: [
    { part: 'List', measure: 'A grid, 10 px between rows, 8 between columns', note: 'row: as many equal columns as options up to three, two for four or more; lead: two columns, the first of three spanning both; tray: four in one row, the picture (136 px) beside its words, scrolling sideways where there is no room' },
    { part: 'Option', measure: 'The picture (the options’ ratio, radius 7, an even 1 px ring of the line, flat), then the name at 12 px weight 500 in ink 1, one line, and why at 11 px in ink 2 at 1.4, always shown' },
    { part: 'Rest', measure: 'The picture’s ring becomes 1.5 px of the accent line; nothing in the option moves' },
    { part: 'Kept', measure: 'A 2 px accent ring and an 18 px true circle of --pu-accent-fill with a white tick over the picture’s top end corner, 6 px in, out of the flow' },
    { part: 'Foot', measure: 'One line: the hint at 11 px in ink 3 and your `idle` actions; once kept, “Kept Second cover”, Undo this (when you give onUnkeep) and `keptExtra`; none with foot={false}' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// PictureSlot: see Card.
// MenuEntry: see Menu.

/** Whole alternatives to rest on, each with why: rest shows, leaving gives back, a press keeps. */
export function RestOptions(props: RestOptionsProps): JSX.Element;

export type RestOption = {
  id: string;
  name: string;
  /** One line: why it is good. Always shown, never only on hover. */
  why: string;
  picture: PictureSlot;
  /** What it passed before it was shown: its tooltip. */
  checks?: readonly string[];
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

export type RestOptionsProps = {
  options: readonly RestOption[];
  label: string;
  /** The id of the one kept, if one is. */
  kept?: string | null;
  /** A press: one step of the consumer's history. */
  onKeep(option: RestOption, index: number): void;
  onUnkeep?(): void;
  /** Resting (pointer or focus) on one; null on leaving the set. */
  onPreview?(option: RestOption | null): void;
  layout?: 'row' | 'lead' | 'tray';
  /** Width over height of the pictures. Default 16 / 9. */
  ratio?: number;
  /** The foot's words while nothing is kept. Default messages.looking.restHint, and tapHint under a finger. */
  hint?: string;
  /** Beside the hint while nothing is kept: the consumer's own actions ("More like these"). */
  idle?: ReactNode;
  /** Beside Undo this once one is kept. */
  keptExtra?: ReactNode;
  /** What the foot says once one is kept. Default messages.looking.kept(name). */
  keptWord?: string;
  /** Draw the foot (a tray carries it in its own head). Default true. */
  foot?: boolean;
  /** Skeleton options while they are being made. Options that come one by one after them go under those that stand. */
  loading?: number;
  menu?(option: RestOption): readonly MenuEntry[] | false;
  ref?: Ref<HTMLDivElement>;
};

export type LookingMessages = {
  /** The browser's name, when it is given no label. */
  library: string;
  /** The search field's name and its placeholder: "Search shapes". */
  search: (kind: string) => string;
  /** The button that empties the search. */
  clear: string;
  /** The browser's close button. */
  close: string;
  add: string;
  addKeepOpen: string;
  /** Said when a thing is added. */
  added: (name: string) => string;
  details: string;
  /** Back from the details to the grid. */
  back: string;
  bookmark: string;
  bookmarked: string;
  /** What nothing found says: "Nothing is called “glow”." */
  nothingCalled: (query: string) => string;
  /** The same, of a search inside the open kind and its group: "Nothing here is called “glow”." */
  nothingHere: (query: string) => string;
  /** What nothing there says, with nothing typed: "Nothing here.", or with the group and the options chosen that leave
   *  nothing: "Nothing here with “Soft” and “Film” chosen." */
  nothingWith: (chosen: readonly string[]) => string;
  /** The button under it, which lets all of those go. */
  showAll: string;
  /** Said as a search settles: "10 found". */
  found: (count: number) => string;
  /** The view switch's three radios. */
  views: Readonly<Record<'large' | 'dense' | 'list', string>>;
  /** The view switch's name. */
  view: string;
  /** The rail of kinds. */
  kinds: string;
  /** The chips of the open kind's groups. */
  groups: string;
  /** The button beside those chips, and the list of every group it opens. */
  allGroups: string;
  /** How many there are of something, as a person reads it: "2,839", and short from a hundred thousand, "133k". Every
   *  count of the browser is written by it, the same on a server and in any browser: it asks nothing of the machine. */
  count: (count: number) => string;
  /** That a picture could not be drawn. No part shows it by itself: a card's \`failed\` brings its own words. */
  notDrawn: string;
  /** RestOptions' foot while nothing is kept: what a mouse does, and what a finger does. */
  restHint: string;
  tapHint: string;
  /** RestOptions' foot once one is kept: "Kept Slope". */
  kept: (name: string) => string;
  undoThis: string;
  /** What a press on a thing that is heard does, and does while it is heard. */
  listen: string;
  stop: string;
  /** BeforeAfter: the words beside its line, the name of the line, and where it stands: "50% before". */
  before: string;
  after: string;
  beforeAfter: string;
  shareBefore: (percent: number) => string;
  /** The mark of a thing new this month. */
  isNew: string;
  /** RestOptions under a finger, once one option is shown. */
  tapAgainToKeep: string;
  /** Not read by any part: words for sort orders, by ids of your own. */
  sorts: Readonly<Record<string, string>>;
  /** ⌘ ↵: more like it. */
  moreLikeIt: string;
  /** Added with the parts: a card's and a tile's lines. */
  open: string;
  rename: string;
  /** The last line of the menu of one's own thing. Where you ask first: "Delete…". */
  delete: string;
  keep: string;
  /** A RestOptions option's checks, after its name: "Checked: contrast · fit". */
  checked: (checks: string) => string;
  /** The keys in the browser's foot. */
  keysAdd: string;
  keysDetails: string;
  keysClose: string;
};

export const LOOKING_MESSAGES: LookingMessages;`,
  example: `function Others({ options, show, keep }: { options: readonly RestOption[]; show: (id: string | null) => void; keep: (id: string | null) => void }) {
  const [kept, setKept] = useState<string | null>(null);
  return (
    <RestOptions label="Others like this piece" options={options} kept={kept} layout="tray"
      onPreview={(o) => show(o ? o.id : kept)}
      onKeep={(o) => { setKept(o.id); keep(o.id); }}
      onUnkeep={() => { setKept(null); keep(null); }} />
  );
}`,
  contract: [
    'Rest (the pointer moving onto an option, or focus) calls onPreview(option) at once; an option that comes under a pointer lying still is not rested on. Leaving the whole set calls onPreview(null), so moving from one option to the next never flashes the original between them; while the keyboard is on an option, that one is shown again instead.',
    'A press calls onKeep(option, index); a press on the kept one does nothing. Undo this calls onUnkeep. The component never applies anything itself.',
    'Every option says why it is good in one line, always drawn; its checks are in its tooltip.',
    'Nothing moves under the pointer while it rests: the name and why are always drawn, the kept tick hangs over the picture’s corner out of the flow, the foot changes its words in place.',
    'Pictures are the consumer’s (PictureSlot): inside a LiveLimit, the option at rest is live; the rest are stills.',
    'A finger has no rest: the first tap previews (onPreview) and marks the option, a second tap on the same option keeps it; a tap on another previews that one; leaving is a tap outside or Done.',
    'Never: keeps on rest; shows an option that is not given; reorders options when one is kept.',
  ],
  states: [
    { state: 'rest', shows: 'The pictures with their names and why lines, the hint in the foot.' },
    { state: 'hover', shows: 'The option under the pointer ringed in the accent line and shown by the consumer.' },
    { state: 'pressed', shows: 'The picture gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'The option in hand carries the focus ring (:focus-visible) and is previewed as on hover: the keyboard previews as the pointer does.' },
    { state: 'disabled', shows: 'An option at 40%, its reason in the tooltip; skipped by the arrows; it neither previews nor keeps.' },
    { state: 'loading', shows: 'As many skeleton options as `loading` says, in the pictures’ ratio, with two skeleton lines each.' },
    { state: 'previewing', shows: 'Touch: the option tapped once, ringed, shown; “Tap again to keep” and Done in the foot.' },
    { state: 'kept', shows: 'The 2 px accent ring and the tick on the kept one; the foot “Kept …” and Undo this.' },
  ],
  keys: [
    { keys: '← →', does: 'With focus on an option: the one before or after, round from the last to the first; focus previews it.' },
    { keys: '↑ ↓', does: 'The same, in the lead layout.' },
    { keys: '↵', does: 'Keep the option in focus.' },
    { keys: 'Space', does: 'Keep the option in focus.' },
    { keys: 'Esc', does: 'While one is shown, wherever focus is: the consumer’s picture returns (onPreview(null)).' },
    { keys: '⇧ F10', does: 'The focused option’s menu.' },
  ],
  pointer: [
    'Rest on an option: shown; leave the set: returned; press: kept.',
    'Undo this names ⌘ Z in its tooltip; the key is yours to bind, with your history.',
    'Right click on an option: its menu (Keep, then `menu`), never the browser’s.',
  ],
  touch: [
    'A tap shows, a second tap keeps. Two a row, or the tray scrolling sideways; Undo this and Done 44 px.',
  ],
  a11y: {
    role: 'A group (role group) named by `label`, of toggle buttons (aria-pressed on the kept one).',
    name: 'The group `label`; each option its name and why, with why, its checks (“Checked: contrast · fit”) and the reason it is off as its description.',
    says: 'On keep: “Kept Second cover”, politely.',
    notes: [
      'Previewing by focus is announced by the option’s own name; what changed on the picture is the consumer’s to say.',
      'Reduced motion: no press scale.',
    ],
  },
  tokens: [
    '--pu-line',
    '--pu-accent',
    '--pu-accent-line',
    '--pu-on-accent',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type',
    '--pu-type-sm',
    '--pu-radius-lg',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-focus-ring',
    '--pu-restoptions-gap',
    '--pu-restoptions-tray-picture',
    '--pu-restoptions-tick',
    '--pu-restoptions-rest-ring',
    '--pu-restoptions-kept-ring',
    '--pu-restoptions-ratio',
  ],
  doDont: [
    { do: 'Offer whole alternatives to rest on, each with why.', dont: 'Offer a list of names to read, or a why that shows only on hover.' },
    { do: 'Keep on a press, as one step.', dont: 'Keep on rest: the picture would change as the pointer passes.' },
  ],
  size: 32526,
};
