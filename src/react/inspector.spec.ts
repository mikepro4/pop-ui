import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Inspector',
  family: 'shell',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Inspector',
    'InspectorSubject',
    'InspectorSearch',
    'InspectorProps',
    'InspectorRailProps',
    'InspectorFound',
    'InspectorFoundProps',
    'InspectorRail',
    'InspectorStatus',
    'INSPECTOR_MESSAGES',
    'InspectorMessages',
  ],
  purpose: 'The housing for what is chosen: tabs whose words stand in the middle of their pills, a line naming the subject with its ⋯ menu and a search for any value, a status line while it loads, the arrange bar when several are chosen, then the consumer’s sections of rows. The same housing for one thing, several and nothing chosen; it folds to a 40 px rail (52 under touch) that still opens every tab.',
  anatomy: [
    { part: 'Head', measure: 'The Panel’s 36 px head: the tabs, each as wide as its word (the same weight chosen or not), 2 px apart, 24 px tall, the word centred, the chosen tab the fill 3; where the words do not fit, their icons (Tabs)' },
    { part: 'Subject', measure: '8 px 8 px 4 px 12 px: with an icon, the kind tile 20 px (its hue at 14%, the icon 14 px in the hue); the name 12 px weight 600 with what it is after it in 11 px regular ink 3, each set on itself, whatever the page gives its h2, and each whole while there is room (where both are long, two fifths of the line and three); then Find (with search) and ⋯ (with menu) as 24 px IconButtons 2 px apart. Under touch the tile is 28 px, the buttons 44 px and 8 px apart' },
    { part: 'Search', measure: 'Find puts a field in the place of the tile and the name, its button now Stop finding; the body shows your results, each place under its Inspector.Found head (“Design · Colour”), the count first (“12 of 142 values”), or “No value matches “glow””' },
    { part: 'Status', measure: 'One line under the subject: a 12 px ring filled by the share, “Loading its picture…” and “62%” (no share: a Spinner and the words), or a 6 px dot of the danger colour, “Could not load: ” and the reason, then Try again and Replace… where they are handled' },
    { part: 'Arrange', measure: 'Several chosen: your buttons that align them, at the top of the body, 8 px in; not drawn while finding' },
    { part: 'Rows', measure: 'Your Sections of ValueRows; under 252 px of the inspector’s own width the row’s name column is 64 px (a container query setting --pu-row-name), 76 to 319, 96 from 320. Docked at a side it is that of the width it has open, so its rows are laid once and no name moves as the panel folds or comes back. Under Inspector.Found it is as wide as its longest name, up to 62% of the row and never under that' },
    { part: 'Rail', measure: 'Inspector.Rail, 40 px (touch 52): the open button and a rule (in a docked panel’s rail the dock draws that button), the subject’s tile, a rule, the tabs as 28 px IconButtons (touch 44; each opens its tab in a popover 280 px wide, 8 px from the rail, toward the picture), a rule, your quick controls' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// IconLike, MenuEntry: see Menu.
// KindHue: see Timeline.
// Tab: see Tabs.
// PanelProps: see Panel.

/** The housing, its rail and a search's results (each also a named export: a server component reaches a client
 *  component's parts only by their own names). */
export const Inspector: (<T extends string = string>(props: InspectorProps<T>) => JSX.Element) & {
  Rail: <T extends string = string>(props: InspectorRailProps<T>) => JSX.Element;
  Found: (props: InspectorFoundProps) => JSX.Element;
};

/** What the inspector is about: one thing, several, or nothing chosen (the frame, the piece). */
export type InspectorSubject = {
  kind: 'one';
  name: string;
  what?: string;
  icon?: IconLike;
  hue?: KindHue;
} | {
  kind: 'several';
  count: number;
  what?: string;
} | {
  kind: 'none';
  name: string;
  what?: string;
  icon?: IconLike;
};

export type InspectorSearch = {
  query: string;
  onQuery(query: string): void;
  /** How many values matched, of how many: said and shown. */
  found?: number;
  total?: number;
};

export type InspectorProps<T extends string = string> = {
  subject: InspectorSubject;
  /** One set in one order, whatever the subject. */
  tabs: readonly Tab<T>[];
  tab: T;
  /** A view changed: not a commit. */
  onTab(tab: NoInfer<T>): void;
  /** true, or why the tab does not apply to the subject: dimmed in place, never removed. Show a tab that applies. */
  applies?(tab: T): true | string;
  /** Find a value (/): the field in the subject's line; children are then the results, under Inspector.Found heads. */
  search?: InspectorSearch;
  /** The subject's ⋯ menu; inside a context-menu provider the registry's \`extend\` lines for a \`subject\` follow it. */
  menu?: readonly MenuEntry[];
  /** One line under the subject while it loads or after it failed: its words, or a line of your own. */
  status?: InspectorStatus | ReactNode;
  /** Several chosen: their align bar, first in the body. Not drawn for one thing or none. */
  arrange?: ReactNode;
  /** More head actions after the tabs. */
  actions?: ReactNode;
  /** The tab's sections of rows, or the search's results. */
  children: ReactNode;
  /** Default messages.inspector.inspector. */
  label?: string;
  /** The panel's id. Give one to dock it in a PanelGroup. */
  id?: string;
  /** The panel's own ground menu. */
  panelMenu?: PanelProps['menu'];
} & Pick<PanelProps, 'dock' | 'sheet' | 'foot' | 'className' | 'ref'>;

export type InspectorRailProps<T extends string = string> = {
  subject: InspectorSubject;
  tabs: readonly Tab<T>[];
  /** true, or why the tab does not apply to the subject: dimmed in place, never removed. */
  applies?(tab: T): true | string;
  /** A tab's body, drawn in its flyout beside the rail. */
  renderTab(tab: T): ReactNode;
  /** A few quick controls under the tabs: IconButtons that open small popovers. */
  quick?: ReactNode;
  /** Open the inspector: the rail's first button, where the fold button was. In a docked panel's rail (\`dock.rail\`)
   *  the dock draws that button itself and opens the panel. */
  onOpen(): void;
  /** Whether the rail draws its own first button. Default true, but false in a docked panel's rail. */
  openButton?: boolean;
  /** The key that opens the panel, for its button's tooltip: "⌥ ⌘ 2". */
  keys?: string;
  /** The panel's name, from which the rail's is made ("Inspector, folded"). Default messages.inspector.inspector. */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The results of one place of the inspector, under its head: "Design · Colour". */
export function InspectorFound(props: InspectorFoundProps): JSX.Element;

export type InspectorFoundProps = {
  /** Where they are: "Design · Colour". */
  where: string;
  /** The words that were looked for: each is shown in ink 1 where it stands in a row's name, the rest of that name in ink 3.
   *  A name that holds none of them (it was found by another word) looks as it does anywhere. */
  found?: readonly string[];
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

export function InspectorRail<T extends string = string>(props: InspectorRailProps<T>): JSX.Element;

/** The subject loading (what loads, "Loading its picture", and how far, 0 to 1), or why it could not. */
export type InspectorStatus = {
  loading: string;
  share?: number;
} | {
  failed: string;
  onRetry?(): void;
  onReplace?(): void;
};

export const INSPECTOR_MESSAGES: InspectorMessages;

export type InspectorMessages = {
  /** The panel's name, when it is given no label. */
  inspector: string;
  /** The name of its tabs, from its own. */
  viewsOf: (label: string) => string;
  /** The folded rail's name, from the panel's, and its first button. */
  folded: (label: string) => string;
  open: (label: string) => string;
  /** The search's button and its field; the same button while the field is there. */
  find: string;
  stopFinding: string;
  /** Several things chosen, as the subject: "3 chosen". */
  severalChosen: (count: number) => string;
  /** The count over the results, shown and said: "12 of 142 values". \`total\` may not be known. */
  valuesFound: (found: number, total: number | undefined) => string;
  /** Nothing matched the words typed. */
  noValue: (words: string) => string;
  /** The button of the subject's menu. */
  more: (name: string) => string;
  /** The subject's line of loading: what loads, then how far it is. */
  coming: (what: string) => string;
  share: (share: number) => string;
  couldNotLoad: (reason: string) => string;
  tryAgain: string;
  replace: string;
};`,
  contract: [
    'A housing: POP UI draws the tabs, the subject’s line, the search field, the status line and the rail; you fill the body with Sections of ValueRows for the tab and decide what each subject shows. Nothing of an editor’s content is built in.',
    'The tabs are one set in one order for every subject; a tab that applies(tab) gives a reason for (Motion with nothing chosen) is dimmed in place with the reason in its tooltip, its count and dot taken off, never removed, so no tab moves. Show a tab that applies: the inspector does not change `tab` by itself.',
    'One thing: its kind tile, name and what it is. Several: the count (messages.inspector.severalChosen) and what they are; arrange first. The rows are yours: give them mixed where values differ, and set every chosen thing in their onCommit. Nothing chosen: the frame or the piece as the subject, by its name.',
    'Find (/ while the inspector has the keyboard): the field replaces the name; onQuery as each letter is typed; pass the results as children under Inspector.Found heads, with found and total for the count, and to each Inspector.Found the words that were looked for (`found`): they stand in ink 1 in the names of its ValueRows, the rest of the name in ink 3. Esc or Stop finding sends an empty query and closes the field; choosing a tab does too, and shows its view. A query given from outside opens the field.',
    'The status line is for the subject’s own loading or failure (what it waits for, Try again, Replace…), never a spinner over the panel; a node of your own may stand in its place.',
    'Folded (PanelGroup’s rail): Inspector.Rail, given as dock.rail, keeps every tab one press away, each opening as a flyout toward the picture without unfolding the panel; a press outside or Esc closes the flyout.',
    'Under the touch scope and not docked, it is the panel’s Sheet: the tabs fill its first line, the subject’s line holds to its top as the rest scrolls. `foot` is not drawn there.',
    'Each view keeps its place in the scroll while another is shown; a new query begins at the top.',
  ],
  states: [
    { state: 'rest', shows: 'The tabs, the subject line, the sections; the chosen tab one step of fill.' },
    { state: 'hover', shows: 'A tab’s word in ink 1, with no fill; a button and a row as their own parts.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the focused tab, button or field; round the panel itself none.' },
    { state: 'disabled', shows: 'A tab that does not apply: its word in the disabled ink, its reason on rest; skipped by the arrows.' },
    { state: 'mixed', shows: 'Several chosen: the count as the subject, your rows Mixed where they differ, the arrange bar first.' },
    { state: 'keyed', shows: 'A tab whose view holds keyed values: a 5 px key dot hung at its top end.' },
    { state: 'loading', shows: 'The status line: a ring that fills by its share, what is loading and how far.' },
    { state: 'error', shows: 'The status line: a danger dot, “Could not load: ” and why, Try again and Replace….' },
  ],
  keys: [
    { keys: '/', does: 'Open the find, with focus in the inspector but not in a text (with search).' },
    { keys: 'Esc', does: 'In the find field: clear and close it, and focus goes back to where it was; in a flyout of the rail: close it.' },
    { keys: '← →', does: 'On the tabs: the tab before or after, and its view (wrapping, past the dimmed ones).' },
    { keys: 'Home', does: 'On the tabs: the first tab.' },
    { keys: 'End', does: 'On the tabs: the last tab.' },
    { keys: '⇥', does: 'From the tabs into the subject’s line, then the rows in order.' },
    { keys: '⇧ F10', does: 'On the subject’s buttons: its ⋯ menu.' },
  ],
  pointer: [
    'Press a tab: its view. Press Find: the field. Press ⋯: the subject’s menu.',
    'Rest 350 ms on a tab: its name and key; on a dimmed tab, why it does not apply.',
    'Right click on the subject’s line: its ⋯ menu; on the body’s ground: panelMenu. With no such menu, and no context-menu provider round it, the browser’s shows.',
    'On the rail: press a tab’s icon for its flyout; press outside to close it.',
  ],
  touch: [
    'The panel’s Sheet (peek, half, full): the tabs 44 px on its first line, the subject’s line under them, Find with 16 px type, ValueRows 52 px. The rail is a desk’s and a tablet’s: its flyouts stay popovers.',
    'A long press on the subject’s line, but not on its buttons: its ⋯ menu.',
  ],
  a11y: {
    role: 'A region (the Panel’s) holding a tablist (the APG Tabs pattern) and its tabpanel; the subject’s name a heading of level 2; Find a search field (type search); each Inspector.Found a group named by its head; a name with marked words is still one name.',
    name: '`label`, default messages.inspector.inspector; the tablist “Inspector views”; the tabpanel by its tab.',
    says: 'The subject’s heading “Title, Text”. In a polite live region: once the typing has rested 700 ms, “12 of 142 values” or “No value matches “glow””; the status as it appears, “Loading its picture…”, “Could not load: …”, not each step of its share.',
    notes: [
      'A dimmed tab is aria-disabled with its reason as its description; the arrows pass it by.',
      'Reduced motion: flyouts appear without scaling.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-panel-head',
    '--pu-fill-3',
    '--pu-well',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-key',
    '--pu-kind',
    '--pu-danger',
    '--pu-row-name',
    '--pu-control-sm',
    '--pu-control-md',
    '--pu-radius-control',
    '--pu-radius-md',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-field',
    '--pu-weight-title',
    '--pu-duration-fast',
    '--pu-rail',
    '--pu-inspector-name',
    '--pu-inspector-name-least',
    '--pu-inspector-flyout',
    '--pu-inspector-tint',
  ],
  doDont: [
    { do: 'Keep one set of tabs in one order and dim what does not apply.', dont: 'Remove a tab for a subject, so the others move.' },
    { do: 'Put a value’s sentence in its row’s tooltip.', dont: 'Fill the panel’s body with explaining notes.' },
    { do: 'Give several chosen things their real counts and Mixed.', dont: 'Say “3 layers” whatever is chosen.' },
  ],
  size: 50452,
};
