import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'PictureField',
  family: 'pictures',
  release: '0.5',
  entry: '/draft',
  exports: [
    'PictureField',
    'PictureInfo',
    'PicturesMessages',
    'PictureFieldProps',
    'PICTURES_MESSAGES',
    'CropEdge',
  ],
  purpose: 'One picture as a value: what it is (its still, its name, its kind and size) with Replace, in four states, empty, loading, filled and failed. A file is chosen, dropped or pasted and handed to the consumer, who reads, stores and answers; the field keeps nothing itself.',
  anatomy: [
    { part: 'Row', measure: 'At least 48 px: the tile, 8 px, the words, 8 px, Replace (a quiet Button of 24 px)', note: 'Touch: 64 px, the tile 56, Replace 44 tall' },
    { part: 'Tile', measure: '48 × 48 px (touch 56), radius 7 (touch 12), the well; the picture in its own shape, as large as the tile allows, flat (no shadow); empty: the picture icon (16 px) in ink 3' },
    { part: 'Words', measure: 'The name 12 px weight 500 in ink 1, one line, cut; under it the facts 11 px tabular in ink 3 (`about`, “JPG · 1920 × 1280 · 412 KB”, else its size when both sides are given), one line' },
    { part: 'Large', measure: 'The panel’s width, the picture in its own ratio held between 2:1 and 1:2 (16:9 with no size given), radius 10 (touch 14), flat; Replace and a ⋯ for the menu over its top end on hover and focus, always under touch', note: 'The name and the facts are then for a reader alone; what went wrong still shows under it' },
    { part: 'Dropping', measure: 'A file held over it: the whole field the accent’s soft fill with an even 1.5 px accent ring and “Drop to replace”, or “Drop it here” when it is empty, in 12 px ink 1 in the middle' },
    { part: 'Loading', measure: 'The tile a still well breathing once in 1.6 s; with a known share, a 16 px ProgressRing (whole at every share) in its middle; “Reading the picture” stands in place of the name' },
    { part: 'Failed', measure: 'The tile with a 6 px danger dot (a true circle) at its top start; the reason in 11 px under the name in the danger colour; with `onRetry`, Try again (a quiet 24 px Button) beside Replace' },
  ],
  api: `import type { JSX, Ref } from 'react';
// PictureSlot: see Card.
// MenuEntry: see Menu.

export function PictureField(props: PictureFieldProps): JSX.Element;

/** What the field needs to know of a picture. */
export type PictureInfo = {
  name: string;
  /** Where its still is: drawn as an image. Left out (and with no \`picture\`), the icon stands in the tile. */
  src?: string;
  /** Its facts, as one line: "JPG · 1920 × 1280 · 412 KB". Left out, its size in pixels when both are given. */
  about?: string;
  width?: number;
  height?: number;
};

export type PicturesMessages = {
  /** The name of an empty field, where a picture's would stand. */
  noPicture: string;
  /** The word on the button: with no picture, and with one. */
  choose: string;
  replace: string;
  /** What the button does, and its name by the field's: "Picture: replace the picture". */
  choosePicture: string;
  replacePicture: string;
  doesFor: (label: string, does: string) => string;
  /** The other two ways to give it a file, said with the button's name and shown on rest. */
  dropOrPaste: string;
  /** The first line of its menu, which opens the device's chooser. */
  chooseLine: string;
  replaceLine: string;
  remove: string;
  /** Over the field while a file is held over it: with no picture yet, and with one. */
  dropFirst: string;
  dropHere: string;
  reading: string;
  tryAgain: string;
  /** A file that is not of the kinds asked for: why is \`wrongKind\`. */
  notTaken: (why: string) => string;
  /** Why a file was not taken: the kinds that are, as words ("PNG, JPEG"), or none when any picture is. */
  wrongKind: (kinds: string) => string;
  /** The part's name, and the label of a commit that moved the point. */
  focus: string;
  /** The point's name, and where it is: "The point kept in view, across 62%, down 38%". */
  focusPoint: string;
  focusAt: (across: string, down: string) => string;
  /** The point's two numbers. */
  focusAcross: string;
  focusDown: string;
  /** The part kept: a corner's name, and the label of a commit that moved one. */
  crop: string;
  /** An edge, before its place: "left 8%". */
  cropEdge: Readonly<Record<CropEdge, string>>;
  /** An edge's number: "Crop left". */
  cropNumber: (edge: string) => string;
  /** The names of the crop's two pairs of numbers. */
  cropAcross: string;
  cropDown: string;
  /** The letters in the numbers' fields. */
  letters: Readonly<Record<'across' | 'down' | CropEdge, string>>;
  moveCrop: string;
  /** Menu lines: the crop taken away; the point back in the middle. */
  showWhole: string;
  pointToMiddle: string;
  /** The part a box of another shape keeps: "Kept for 9:16". */
  keptFor: (ratio: string) => string;
  /** Said after a commit: "Crop, left 8%, top 6%". */
  nowAt: (what: string, where: string) => string;
  /** In the field while no family is chosen. */
  chooseFont: string;
  searchFonts: string;
  /** The count while the families are still coming, and once they are here. */
  fetchingFonts: string;
  fonts: (count: number) => string;
  noFont: (query: string) => string;
  /** The heading over the whole list, under the pinned groups. */
  allFonts: string;
  /** The names of the two lines of filters, for a reader. */
  kindsOfFont: string;
  onlyFonts: string;
  /** The kinds offered when none are given, by category, in this order. */
  kinds: Readonly<Record<string, string>>;
  /** A filter, and a row's hint. */
  variable: string;
  axes: (count: number) => string;
  widthAxis: string;
  italics: string;
  script: string;
  anyScript: string;
  /** A script's name in words, for one given by a code: { latin: 'Latin' }. Left out, it is shown as given. */
  scripts: Readonly<Record<string, string>>;
  uploadFont: string;
  copyFamilyName: string;
  /** Said after a commit: "Font: Space Grotesk". */
  fontIs: (label: string, family: string) => string;
  findStyle: string;
  /** The chips' name for a reader, and the first of them. */
  kindsOfStyle: string;
  allStyles: string;
  /** Said as the search or the group changes. */
  styles: (count: number) => string;
  noStyle: (query: string) => string;
  /** The button that opens them all. */
  moreStyles: (count: number) => string;
};

export type PictureFieldProps = {
  label: string;
  /** The picture it holds, or null. */
  value: PictureInfo | null;
  /** A file chosen, dropped or pasted, once. Read and store it, and answer with a new \`value\` or an \`error\`; while a
   *  promise given back is pending the field shows it is reading and takes no other file. The drop and the paste it
   *  takes are prevented, not stopped: a zone of your own over the whole page hears them too, and leaves alone what is
   *  \`defaultPrevented\`, or it takes the same file again. */
  onChoose(file: File): void | Promise<void>;
  /** Remove, in its menu and by ⌫; left out, no Remove. */
  onRemove?(): void;
  /** The kinds of file taken, as a file input writes them: "image/png,image/jpeg". Default any picture. */
  accept?: string;
  /** Your own still in place of an image of \`src\`. A function is told it is near and not live: the field asks for a still. */
  picture?: PictureSlot;
  /** Being read or uploaded: true, or the share done from 0 to 1. */
  loading?: boolean | number;
  /** Why the last file was not taken, or what is wrong with the one it holds. */
  error?: string;
  onRetry?(): void;
  /** row (default) or large: the panel's width in the picture's own shape. */
  layout?: 'row' | 'large';
  /** Lines of your own after the field's in its menu; false for no menu of its own. */
  menu?: readonly MenuEntry[] | false;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

export const PICTURES_MESSAGES: PicturesMessages;

/** An edge of the part of a picture that is kept. */
export type CropEdge = 'left' | 'top' | 'right' | 'bottom';`,
  example: `function Photo({ upload }: { upload: (file: File) => Promise<PictureInfo> }) {
  const [picture, setPicture] = useState<PictureInfo | null>(null);
  const [error, setError] = useState('');
  return (
    <PictureField label="Picture" value={picture} accept="image/*" {...(error ? { error } : {})}
      onChoose={async (file) => {
        setError('');
        try { setPicture(await upload(file)); } catch { setError('The file could not be read.'); }
      }}
      onRemove={() => setPicture(null)} />
  );
}`,
  contract: [
    'The field never reads, stores or sends a file: Choose or Replace opens the device’s chooser, a file dropped on it or pasted into it (⌘ V with the keyboard on it) goes to onChoose, one file a time, the first that `accept` takes; and the consumer answers with a new value or an error. Whether a picture is taken is always the consumer’s.',
    'A promise from onChoose shows loading until it settles; `loading` as a share shows it on the ring; the field takes no other file meanwhile.',
    'There is no onCommit: the consumer that takes a new picture makes it one step of its own history.',
    'Only a file from the device counts as a drop: a piece of the page dragged over it is not taken and shows nothing; a file outside `accept` is refused in words (“Not taken: it takes PNG, JPEG”) and onChoose is not called.',
    'The picture lies flat in its tile: no shadow under it in any state.',
    'Its menu: Choose… or Replace…, Remove (with onRemove), Try again (with an `error` and onRetry), then the consumer’s lines; `menu` false leaves it none.',
    'Never: shows the browser’s file input; holds the file; a picture drawn with a shadow.',
  ],
  states: [
    { state: 'rest', shows: 'Empty: the picture icon in the well and “No picture”, Choose. Filled: the still, the name, the facts and Replace.' },
    { state: 'hover', shows: 'The row one step of fill in 140 ms; in the large form Replace and the menu appear over the picture.' },
    { state: 'pressed', shows: 'Replace gives to 0.97 in 90 ms (not under a finger).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring on Replace (the field’s one stop, but for Try again) or round the large picture.' },
    { state: 'dragging', shows: 'A file held over it: the accent’s soft fill, the even accent ring and the words Drop to replace.' },
    { state: 'disabled', shows: 'At 40%, no chooser, no drop and no paste; the reason in the button’s tooltip.' },
    { state: 'error', shows: 'The danger dot, the reason under the name in the danger colour, Try again beside Replace with `onRetry`.' },
    { state: 'loading', shows: 'The still well breathing, the ring of the share when known, the name saying it is being read.' },
  ],
  keys: [
    { keys: '↵', does: 'On Replace: the device’s chooser.' },
    { keys: 'Space', does: 'On Replace: the chooser.' },
    { keys: '⌘ V', does: 'With the keyboard on the field: a picture file on the clipboard is handed to onChoose; words are left alone.' },
    { keys: '⌫', does: 'With the keyboard on the field: remove the picture (with onRemove).' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press Replace (or Choose): the device’s chooser. Drop a file on it: onChoose. Rest on Replace: “Or drop one here, or paste it”.',
    'Right click: its menu, never the browser’s.',
  ],
  touch: [
    'The same: a 64 px row, the tile 56 px, Replace 44 px tall; Replace opens the device’s own chooser.',
    'A long press: its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'A group named by `label`, aria-busy while it reads; Replace a button whose description holds the picture’s name and its facts, or the reason.',
    name: '“Picture: replace the picture” or “Picture: choose a picture”.',
    says: 'In a polite live region: “Reading the picture” while it reads, then the picture’s name when taken, or the reason when not.',
    notes: [
      'The tile’s still is decoration (aria-hidden); the name says what it is.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-radius-lg',
    '--pu-radius-xl',
    '--pu-accent',
    '--pu-accent-soft',
    '--pu-danger',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-duration-pulse',
    '--pu-picturefield-tile',
    '--pu-picturefield-row',
    '--pu-picturefield-acts',
  ],
  doDont: [
    { do: 'Read, upload and keep the file yourself; answer with a value or an error.', dont: 'Expect the field to store a picture.' },
    { do: 'Lay the picture flat in its tile.', dont: 'Put a shadow under it.' },
  ],
  size: 34206,
};
