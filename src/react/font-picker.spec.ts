import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'FontPicker',
  family: 'pictures',
  release: '0.5',
  entry: '/draft',
  exports: [
    'FontPicker',
    'FontFamily',
    'FontGroup',
    'FaceLoad',
    'FontPickerProps',
    'searchFonts',
    'FontFilters',
  ],
  purpose: 'A font chosen from the consumer’s list, each family named in its own face: a field in the row that opens a list of thousands drawn a screenful at a time, with search as you type, the kinds as chips, filters for what a variable font has, the consumer’s pinned groups first (recent, its own), and a preview on rest or arrows before a press keeps it.',
  anatomy: [
    { part: 'Field', measure: 'A 24 px field in a row (touch 44): the family in its own face (12 px; the interface’s face until it has come), a 12 px chevron at the end; “Choose a font” in ink 3 for none, Mixed when several differ' },
    { part: 'List', measure: 'A popover 320 px wide and at most 512 px tall (or the window less 16): the search (24 px, the keyboard in it on opening), the kinds as chips (one row, scrolling sideways), the filters your families give a use for (Variable, Width axis, Italics) and the script, the count (11 px ink 3), the rows', note: 'Touch: a sheet at full height, the search held at its top' },
    { part: 'Row', measure: '32 px (touch 52), straight (radius 0), a hairline border-top between every two rows: the name 14 px in its own face, cut; a hint at the end (“Variable”, “3 axes”, 11 px ink 3); a check for the chosen', note: 'The row in hand one step of fill; the chosen the accent’s soft fill' },
    { part: 'Heading', measure: 'A pinned group’s title, 11 px weight 500 in ink 3, as a row of 32 px with no line above it' },
    { part: 'Foot', measure: 'With `onUpload`: a line as tall as a row, Upload a font, with the plus icon, after a hairline' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.
// Align: see Menu.

export function FontPicker(props: FontPickerProps): JSX.Element;

/** A family as the list shows it: what choosing it gives, what the row says, and what it has. */
export type FontFamily = {
  /** What choosing it gives, and what its face is asked for by. */
  family: string;
  /** The name shown and searched, when it is not the family's own. */
  label?: string;
  category?: string;
  variable?: boolean;
  /** Its axes, by their tags: "wght", "wdth". */
  axes?: readonly string[];
  italic?: boolean;
  scripts?: readonly string[];
};

/** Families listed first under a heading: the recent ones, your own. */
export type FontGroup = {
  title: string;
  families: readonly string[];
};

/** A face asked for: resolves to a CSS family name, or null where it cannot be had; \`cancel\` when nobody waits for it. */
export type FaceLoad = {
  done: Promise<string | null>;
  cancel(): void;
};

export type FontPickerProps = Controlled<string | null> & ValueEvents<string | null> & {
  /** The accessible name and the commit's label. */
  label: string;
  /** Every family, the most used first; null while they come. */
  families: readonly FontFamily[] | null;
  /** Groups listed first: the recent ones, your own. */
  pinned?: readonly FontGroup[];
  /** Loads what a family's name is drawn in: asked once a name has stood near the view for 90 ms, cancelled when it
   *  leaves before the face has come. */
  loadFace?(family: string): FaceLoad;
  /** The kinds offered as chips, by category. Default the five common ones, those your families have. */
  kinds?: readonly {
    value: string;
    label: string;
  }[];
  /** Resting on a row, or moving to it by the arrows, sends it as input. Default true. */
  preview?: boolean;
  /** A line at the list's foot. It opens nothing itself: yours to answer. */
  onUpload?(): void;
  align?: Align;
  /** Several things in different families: a choice sets them all. */
  mixed?: boolean;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** Why the list could not come, or what is wrong with the family. */
  error?: string;
  /** Adds a hidden input to a form. */
  name?: string;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * The families that answer a query and pass the filters, best first: the name itself, a name beginning with the query,
 * a word of it beginning with it, a name holding it, a name holding every word of it. Among equals, the list's own
 * order (the most used first, when it is given so).
 */
export function searchFonts<T extends FontFamily>(families: readonly T[], query: string, filters?: FontFilters): T[];

export type FontFilters = {
  category?: string;
  variable?: boolean;
  width?: boolean;
  italic?: boolean;
  script?: string;
};`,
  example: `function Typeface({ families, load }: { families: readonly FontFamily[] | null; load: (family: string, signal: AbortSignal) => Promise<string | null> }) {
  const [font, setFont] = useState<string | null>('Inter');
  const [trying, setTrying] = useState<string | null>(null);
  return (
    <div>
      <p style={{ fontFamily: trying ?? font ?? 'inherit' }}>The words</p>
      <FontPicker label="Font" families={families} value={font} pinned={[{ title: 'Recent', families: ['Inter'] }]}
        loadFace={(family) => { const c = new AbortController(); return { done: load(family, c.signal), cancel: () => c.abort() }; }}
        onInput={(f) => setTrying(f)} onCancel={() => setTrying(null)}
        onCommit={(c) => { setTrying(null); setFont(c.value); }} />
    </div>
  );
}`,
  contract: [
    'A press on a row or ↵ on the row in hand is one commit (label its own) and closes the list; the family it already has commits nothing. Resting on a row or moving to it by the arrows calls onInput(family, gesture) once a change of what is shown, all in one gesture, which the commit then has (`preview` false: none). The pointer leaving the rows, a search or a filter, and closing without choosing (Esc, a press outside, ⇥ past its last control) call onCancel(from) once something was shown, so the preview goes back.',
    'The list is virtual: only the rows in view and four either side exist, placed over a spacer of the whole height (useVirtualRows), so the page holds as few for two thousand families as for twenty; the row in hand and the chosen are always drawn.',
    'Faces: a row asks loadFace once it has stood in view, or within four rows of it, for 90 ms, and cancels the request when scrolled away first; a face that came is kept for the page, so a row scrolled back is drawn at once; a face that could not be had is asked again the next time the row is drawn; until then the name is in the interface’s face, never blank.',
    'Search ranks so: the name itself, a name beginning with the query, a word of it beginning it, a name holding it, a name holding every word of it; case and accents are not read; within a rank the list’s own order. Typing in the search starts at the top on the best answer. The kinds, filters and script narrow the list; with nothing typed and nothing narrowed, the pinned groups stand first under their headings, then every family under All fonts.',
    'Opening puts the keyboard in the search (under a finger, once the search is tapped) with nothing typed and scrolls the chosen family into the list’s middle; a letter typed on the closed field opens it with the search begun.',
    'The families and their faces are the consumer’s: POP UI ships no font and fetches nothing itself.',
    'Never: a row with rounded corners and no line between; a name drawn blank while its face comes; a request left running for a row scrolled away; the browser’s select.',
  ],
  states: [
    { state: 'rest', shows: 'The field with the family in its own face; closed.' },
    { state: 'hover', shows: 'The field one step of fill; in the list the row under the pointer one step of fill and previewed, once the pointer moves.' },
    { state: 'pressed', shows: 'The field keeps the pressed fill while its list is open.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the field; in the list the row in hand one step of fill (the keyboard staying in the search).' },
    { state: 'disabled', shows: 'At 40%, the list does not open; the reason in the tooltip (under a finger, under the field).' },
    { state: 'mixed', shows: 'Several things in different families: Mixed in ink 3; a choice sets them all.' },
    { state: 'error', shows: '`error`: the reason under the field in the danger colour, and a 1 px ring of it; the field still shows the family and opens.' },
    { state: 'loading', shows: '`families` null: “Fetching the fonts” in place of the count, over twelve still rows.' },
    { state: 'empty', shows: 'Nothing answers: No font called “Gill”, or No font has all of these.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'On the closed field: open. In the list: the row before or after (previewed), past headings.' },
    { keys: 'PgUp PgDn', does: 'A screenful of rows.' },
    { keys: '↵', does: 'On the closed field: open. In the list: keep the row in hand.' },
    { keys: 'Space', does: 'On the closed field: open.' },
    { keys: 'Type', does: 'On the closed field: open with the search begun. In the list: search.' },
    { keys: 'Esc', does: 'Close without choosing: the preview goes back.' },
    { keys: '⇥', does: 'From the search to the chips, the filters and the foot; past the last, close without choosing and go on.' },
    { keys: '⇧ F10', does: 'On the field: its menu.' },
  ],
  pointer: [
    'Press the field: open. Rest on a row: previewed. Press a row: kept.',
    'Wheel: scrolls the rows; the search, chips and filters stay.',
    'Right click on the field: its row’s menu (Copy the family’s name, then the lines of a ValueRow it stands in), never the browser’s.',
  ],
  touch: [
    'A sheet at full height: the search held at its top, rows of 52 px with a straight line between; a tap shows the family (onInput), a second tap on it keeps it; Done without keeping puts it back. With `preview` false one tap keeps.',
    'A long press on the field: its menu.',
  ],
  a11y: {
    role: 'The field a combobox that opens a dialog named by `label`; in it the search, a combobox over a listbox with aria-activedescendant; a heading presentation.',
    name: '`label` and the family: “Font, Inter”.',
    says: 'The row in hand by its name, “Space Grotesk, Variable”; the count as the search changes (“24 fonts”) in a polite live region; after a commit, “Font: Space Grotesk”.',
    notes: [
      'aria-setsize and aria-posinset on every row.',
      'A name in its own face may be hard to read (a script face): its accessible name is plain text.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-well-hover',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-danger',
    '--pu-radius-control',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-fontpicker-width',
    '--pu-fontpicker-most',
    '--pu-fontpicker-row',
    '--pu-fontpicker-settle',
  ],
  doDont: [
    { do: 'Give your families with a loader that can be cancelled; order them most used first.', dont: 'Load every face when the list opens: a list flung past should ask for nothing.' },
    { do: 'Part the rows with straight hairlines.', dont: 'Round the rows and leave them without a line between.' },
  ],
  size: 47174,
};
