import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'EaseLibrary',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'EaseLibrary',
    'OwnEase',
    'EaseChoices',
    'EaseLibraryProps',
    'EASE_MESSAGES',
    'EaseMessages',
  ],
  purpose: 'The library of easings, always in place: the 58 standard presets in 8 groups, a field to find one, starred and recent, and a shelf for easings of your own. Resting on one shows it on the curve and the picture; leaving puts back what was; a press keeps it. Copy any of them as CSS. Docked beside a curve, as a sheet of tiles, or as a strip of quick picks.',
  anatomy: [
    { part: 'Dock', measure: '236 px wide, the panel’s ground; head 8 px inset with the find field (24 px) and the shelves (a segmented row of four, equal widths)', note: 'Under a finger 308 px; its rows, its find field and its shelves 44 px' },
    { part: 'Groups', measure: 'A title of 11 px weight 500 in ink 3 with its count, 6 px above and 4 below; its sentence in its tooltip' },
    { part: 'Rows', measure: '28 px, straight (radius 0), a hairline border-top between every two rows, the chosen row included; the glyph 34 × 20, the name 12 px in ink 2 (ink 1 on hover and chosen), 8 px between; the star an IconButton of 24 px at the end', note: 'The star shows on hover, on focus and when starred; always under a finger' },
    { part: 'Chosen row', measure: 'The accent at 18% (12% in the light theme)' },
    { part: 'Sheet tiles', measure: 'Tiles at least 148 px wide, 8 px apart: the glyph 128 × 56, a track of 128 × 14 (radius 7) with a 28 × 10 card that moves by the easing, the name 12 px, the numbers 11 px', note: 'Two a row on a phone’s width. A tile has no star of its own: Star is in its menu' },
    { part: 'Strip', measure: 'Six quick picks (first when given, then starred, then recent) of 36 × 28, 4 px apart, then “All 58”, by how many presets there are to choose (28 px tall)', note: 'Touch: 44 × 44' },
    { part: 'In a popover', measure: '320 px tall, or what the popover’s room leaves it, down to 160: the list scrolls under the find field and the shelves', note: 'A strip’s, a row’s and that of a cut between two scenes' },
    { part: 'Empty', measure: '“No easing is called that. Try out, spring or snap.” 12 px in ink 2, 16 px by 8 of padding' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease, EaseKind, EasePreset: see Time model.

export function EaseLibrary(props: EaseLibraryProps): JSX.Element;

export type OwnEase = {
  name: string;
  ease: Ease;
};

/** Which easings there are to choose, in the library and in a part that has one in it. */
export type EaseChoices = {
  /** Easings of your own, with their names: your data, on the library's shelf for them, and called so wherever one is in
   *  hand. */
  own?: readonly OwnEase[];
  /** Whether an easing may be chosen here. One that may not is nowhere to be chosen: it is on no shelf and among no quick
   *  picks, the menu has no line that sets it, and it cannot be pasted. A curve a hand makes is told as ever, for
   *  \`onCommit\` to refuse. One tried on as it stops being allowed is put back. */
  allows?(ease: Ease): boolean;
};

export type EaseLibraryProps = EaseChoices & {
  /** The easings a team keeps, with their names: a shelf of its own before the person's own. Nothing on it is renamed or
   *  deleted here. Left out or empty, there is no such shelf. */
  house?: readonly OwnEase[];
  /** What that shelf is called: the team's name, a short one. Default "House". */
  houseName?: string;
  /** Draft, and may still change. All holds the \`house\` shelf and the person's \`own\` easings too, before the groups, and so
   *  what is typed in the find field finds them there. Left out, All is the standard ones alone. */
  ownInAll?: boolean;
  /** Draft, and may still change. In the sheet of tiles one press takes an easing, with no first press that shows it and no
   *  Keep button. (A row takes it at one press anyway.) */
  tapKeeps?: boolean;
  /** Draws its loading state (skeleton rows) until the consumer's own curves are ready; everything else keeps working. */
  loading?: boolean;
  /** The easing in hand: its row or tile is chosen. */
  value?: Ease;
  /** Resting on one: wear it (null when the pointer leaves). */
  onPreview?(ease: Ease | null): void;
  /** A press keeps it. Return \`false\` when you do not take it: then it is not one of the recent, and is not said. */
  onPick(ease: Ease): void;
  /** Keep the easing in hand on the own shelf, under a name typed in place. */
  onSave?(saved: OwnEase): void;
  /** Rename one of your own (its line in the row's menu is there only when this is given). */
  onRename?(saved: OwnEase, name: string): void;
  /** Delete one of your own (its line in the row's menu is there only when this is given). */
  onDelete?(saved: OwnEase): void;
  /** Preset ids. Controlled, or kept in the component from defaultStarred. */
  starred?: readonly string[];
  defaultStarred?: readonly string[];
  onStarred?(ids: string[]): void;
  /** The last easings picked, newest first; kept for this session in the component when left out. */
  recent?: readonly Ease[];
  /** What the strip leads with, before the starred and the recent, under names of its own ("Slowing"). */
  first?: readonly OwnEase[];
  /** The presets shown; default the model's 58. */
  presets?: readonly EasePreset[];
  layout?: 'dock' | 'sheet' | 'strip';
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

export const EASE_MESSAGES: EaseMessages;

export type EaseMessages = {
  /** A row's name, and the first words of an easing's control: "Easing". */
  easing: string;
  /** The library's name: "Easings". */
  easings: string;
  /** The line and the button that open the whole library. */
  everyEasing: string;
  /** The strip's button: "All 58". */
  allEasings: (count: number) => string;
  findEasing: string;
  noEasing: string;
  shelves: Readonly<Record<'all' | 'starred' | 'recent' | 'yours', string>>;
  /** The shelf of the easings a team keeps, where the application gives them no name (\`houseName\`). */
  houseShelf: string;
  noneStarred: string;
  noneRecent: string;
  noneYours: string;
  star: (name: string) => string;
  unstar: (name: string) => string;
  keep: string;
  keepAs: string;
  /** The field a name is typed in, to keep an easing or rename one. */
  easeName: string;
  use: string;
  renameEasing: string;
  deleteEasing: string;
  copyAsCss: string;
  copyEasing: string;
  pasteEasing: string;
  /** An easing in its place in the library: "Out, expo, Arrive, 8 of 10". */
  inGroup: (name: string, group: string, at: number, of: number) => string;
  /** What the row's control is called: "Easing: Out, expo". */
  easingIs: (name: string) => string;
  /** The sentence of the row's drag, in its tooltip. */
  bendHow: string;
  /** Said after a bend or a step: "Its own curve, .20 1 .30 1". */
  easeSaid: (name: string, numbers: string) => string;
  /** What each kind of easing is called, when it has no preset's name. */
  kindNames: Readonly<Record<EaseKind, string>>;
  ownCurve: string;
  curve: string;
  curveWithPoints: string;
  spring: string;
  steps: (count: number) => string;
  /** What the pad says in the room of its numbers when the easing is not a curve. */
  notACurve: Readonly<Record<'hold' | 'spring' | 'steps' | 'points' | 'smooth', string>>;
  handleLeaving: string;
  handleArriving: string;
  handleAt: (time: string, value: string) => string;
  /** Names a preset by its id, to translate the 58 (English when left out). */
  easeNames: Readonly<Record<string, string>>;
  groupNames: Readonly<Record<string, string>>;
  /** One sentence for each group, in its title's tooltip. */
  groupAbout: Readonly<Record<string, string>>;
  curves: string;
  valueGraph: string;
  speedGraph: string;
  showSpeed: string;
  showValue: string;
  easyEase: string;
  easeIn: string;
  easeOut: string;
  linear: string;
  hold: string;
  flatten: string;
  stronger: string;
  softer: string;
  joined: string;
  broken: string;
  joinKey: string;
  breakKey: string;
  /** Said when a keyframe's speed cannot carry through it (a spring, steps or hold beside it, or a flat side). */
  cannotJoin: string;
  snappingOn: string;
  snappingOff: string;
  fit: string;
  zoom: string;
  selectEveryKey: string;
  everyValue: string;
  previousKey: string;
  nextKey: string;
  show: (name: string) => string;
  hide: (name: string) => string;
  values: string;
  tools: string;
  out: string;
  in: string;
  influence: string;
  speed: string;
  squeezed: string;
  noKeys: (name: string) => string;
  /** The curves in a timeline too low for all of them: what is folded and, where its top edge is dragged, how to see it. */
  foldedCurves: (edge: boolean) => string;
  /** A keyframe: "Opacity, keyframe at 0.70 seconds, 100%, Curve". */
  keyAt: (row: string, seconds: string, value: string, kind: string) => string;
  /** The segment in hand: "Opacity 0 to 100 % · 0.20 to 0.70 s". */
  segment: (name: string, from: string, to: string, unit: string, start: string, end: string) => string;
  /** Said after each commit: "Easy ease, Opacity 0.20 to 0.70 seconds". */
  segmentSaid: (what: string, name: string, start: string, end: string) => string;
  secondsShort: string;
  perSecond: (unit: string) => string;
  moveKeys: string;
  keyValue: string;
  stretchKeys: string;
  /** A handle of the box round several keyframes: "Stretch 4 keyframes from the right". */
  stretchFrom: (count: number, side: 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw') => string;
  /** What a stretch comes to: its share of what it was, and in time its new length too: "1.20 s, 150%". */
  stretched: (percent: number, seconds?: string) => string;
  copied: string;
  nothingToPaste: string;
};`,
  contract: [
    'Resting on a row or a tile (or focusing it) calls onPreview(ease); leaving the library calls onPreview(null); a press calls onPick(ease). Previewing is drawing only: the consumer stores nothing on it.',
    'What opens it puts the keyboard in its find field (EaseRow’s popover, the strip’s, CurveEditor’s E), so typing narrows the list at once; a sheet does not, so no keyboard rises. Find matches the easings’ names and, in All and Starred, the groups’ names, without case or accents; three letters or more also match words inside names (“exp” finds Out, expo).',
    'Shelves: All (by group, gentlest first), Starred, Recent (the last 8 picks, newest first), Yours (own, with Keep as… when onSave is given). A shelf with nothing on it says what puts things there. Starred and recent are the library’s own until you pass them.',
    'The easings a team keeps are given as `house`: a shelf of their own before Yours (a chip in the sheet of tiles), called `houseName` (“House”), and there only while it has one. They are used, found and named as your own are, and nothing here renames or deletes them.',
    'Easings of your own are given as `own`, each with its name: they are on the shelf Yours, and wherever one is in hand it is called by that name. In the sheet of tiles they are one more chip, Yours, after the groups.',
    'With `ownInAll` (a draft) All holds the house shelf and Yours before the groups, so find looks in them too, by their names and by the shelf’s.',
    '`allows` says of an easing whether it may be chosen here. One that may not is on no shelf and among no quick picks, also where it was picked or starred before. One being tried on as it stops being allowed is put back by one onPreview(null), and the keyboard, where a quick pick had it, goes to the pick beside it.',
    'A row’s right-click menu: Use, Star or Unstar, Copy as CSS (toCSS’s text on the clipboard), and for one of your own, after a separator, Rename… (with onRename) and Delete (with onDelete).',
    'layout="sheet" is the tiles, for a Sheet: a first tap shows (onPreview), and a second on the same tile, or Keep in its head, keeps (onPick). With `tapKeeps` (a draft) the first keeps, and there is no Keep. A dock under a finger stays rows.',
    'Return false from onPick and the easing is neither put in Recent nor said.',
    'Never: ships anybody’s saved set (the shelf Yours is your data); calls onPick on a rest; a row drawn with a rounded corner and a one-edge line.',
  ],
  states: [
    { state: 'rest', shows: 'Rows with their glyphs still; the chosen row in the accent’s faint fill.' },
    { state: 'hover', shows: 'The row one step of fill, its glyph’s dot running, its star shown; the curve and the picture wear it (through onPreview).' },
    { state: 'pressed', shows: 'The row takes the pressed fill until it is kept.' },
    { state: 'focus', shows: 'The focused row with an even 1.5 px accent ring inside, and previewed as on hover.' },
    { state: 'loading', shows: 'The own shelf while the consumer’s curves come: three skeleton rows of 28 px.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The row before or after (previewed), with the keyboard in the find field or anywhere in the library; in tiles, a line of tiles up or down.' },
    { keys: '← →', does: 'In tiles: the tile before or after.' },
    { keys: 'Home', does: 'The first easing (in the find field, while nothing is typed in it).' },
    { keys: 'End', does: 'The last, likewise.' },
    { keys: '↵', does: 'Keep the one reached; in Keep as… or Rename…, keep the name typed.' },
    { keys: 'Esc', does: 'Leave without keeping: the preview is put back. While a name is typed: stop naming.' },
    { keys: '⇥', does: 'In a strip: the next quick pick, previewed as it takes focus.' },
    { keys: '⇧ F10', does: 'The menu of the row reached.' },
  ],
  pointer: [
    'Rest on a row: it is worn; leave: what was comes back; press: kept.',
    'Press a star: starred or not (the row is not picked).',
    'Right click a row: its menu.',
    'Wheel: scrolls the body; the head stays.',
  ],
  touch: [
    'As a sheet: the groups, and Yours, as chips over tiles two a row; a tap shows, a second tap or Keep keeps, and closing the sheet without keeping puts back what was.',
    'As a dock: rows of 44 px; a tap keeps.',
    'A long press on a row or a tile: its menu (Use, Star, Copy as CSS).',
  ],
  a11y: {
    role: 'A listbox with options in groups (role group named by the group) and a find field (combobox), for dock and sheet; the strip a toolbar of buttons.',
    name: '`label`, default “Easings”.',
    says: 'Each option is named with its place, “Out, expo, Arrive, 8 of 10”; after keeping, “Easing: Out, expo” in a polite live region.',
    notes: [
      'aria-activedescendant keeps focus in the find field while ↑ ↓ move through the options.',
      'Reduced motion: dots and cards do not run.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-line',
    '--pu-hairline',
    '--pu-well-hover',
    '--pu-press',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type',
    '--pu-type-sm',
    '--pu-focus-ring',
    '--pu-easeglyph-w',
    '--pu-easeglyph-h',
    '--pu-easelibrary-dock',
    '--pu-easelibrary-row',
    '--pu-easelibrary-tile',
  ],
  doDont: [
    { do: 'Keep the library in place beside the curve, as CurveEditor does.', dont: 'Hide the presets behind a menu of names.' },
    { do: 'Part the rows with a straight hairline.', dont: 'Round the rows and leave them without a line between.' },
    { do: 'Give your saved curves through `own`.', dont: 'Add them to the standard presets: the 58 are the same for everybody.' },
    { do: 'Leave out by `allows` what your player cannot play.', dont: 'Offer an easing and refuse it once it is picked.' },
  ],
  size: 44476,
};
