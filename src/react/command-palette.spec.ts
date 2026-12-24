import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Command palette',
  family: 'overlays',
  release: '0.3',
  entry: '/draft',
  exports: [
    'CommandPalette',
    'PaletteItem',
    'PaletteSource',
    'CommandPaletteProps',
    'scorePaletteItem',
    'COMMAND_MESSAGES',
    'CommandMessages',
  ],
  purpose: 'One field over the window for doing and going: type a few letters and run a command, or reach a thing you list (a layer, a page, a format), by name, by initials or by its key. The commands are the menu registry’s, so a palette line, a menu line and a key are one act. What else it finds, and any line that sends the typed words somewhere, is yours.',
  anatomy: [
    { part: 'Scrim', measure: 'Over the window: black at 58% in the dark theme, the ink at 24% in the light; a press on it closes' },
    { part: 'Panel', measure: '112 px from the window’s top (nearer in a low window), centred; at least 640 px wide, as wide as its longest row with its keys, at most the window less 32; at most 520 px tall; radius 14 as a superellipse; the raised ground; the floating shadow' },
    { part: 'Field', measure: '52 px; the search icon 16 px in ink 3, 16 px in; the words 15 px; the section it is narrowed to as a chip before the words; Esc as a key tile at its end, a button that does as the key does' },
    { part: 'Sections', measure: 'Chips under the field (All, Commands and each source’s title), 8 px 12 px 4 px around, none where there is only one section; below, the list scrolls: each section’s title 11 px in ink 3, 10 px above, 4 below' },
    { part: 'Row', measure: '34 px, radius 8 (the panel’s 14 less its inset, concentric); columns 20 px icon or picture · the label (13 px ink 1, the typed letters marked) · where it lives (11 px ink 3) · its keys as tiles; one line; a window narrower than the row cuts it, where it lives first, and its tooltip has the whole', note: 'The row in hand is the well’s hover fill, as a Menu’s line in hand' },
    { part: 'Trailing', measure: 'Your one line, always last while words are typed and in view at the list’s foot, with ⌘ ↵ as its key' },
    { part: 'Empty', measure: 'messages.overlays.noneFound(words) as a quiet line; the trailing line stays, so nothing typed is lost' },
    { part: 'Touch', measure: 'A full Sheet: the field at its top with 16 px words, the chips one scrolling row, rows of at least 48 px with 15 px labels, a long one on up to three lines; why a row is off under its name' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// IconLike: see Menu.
// KindHue: see Timeline.
// MenuRegistry: see ContextMenu and registry.

export function CommandPalette(props: CommandPaletteProps): JSX.Element;

export type PaletteItem = {
  /** Its own among the rows of its source; and among the commands and the other sources' rows too, for \`recent\` names a row by it
   *  alone. */
  id: string;
  label: string;
  /** Where it lives, or what it is, quiet at the row's end: "Arrange", "Text layer". */
  where?: string;
  /** As the key table writes it: "⌥ A". Shown as the platform writes it. */
  keys?: string;
  /** Its spelling off a Mac, where it is not the one the rule gives: "Ctrl Alt C". */
  otherKeys?: string;
  icon?: IconLike;
  /** A 20 px picture in place of the icon (a tile of a library). */
  picture?: ReactNode;
  /** A kind's hue for the icon's tile. */
  hue?: KindHue;
  /** More words it is found by: what it does, its numbers. */
  words?: string;
  /** It is on (the theme in force, the page shown): a tick after its name. false says that it can be and is not. */
  checked?: boolean;
  /** true, or the reason: it is listed after the others, off, and says why. */
  disabled?: boolean | string;
  /** Called once the palette has closed, with the keyboard back where it was. */
  run(): void;
};

export type PaletteSource = {
  id: string;
  /** Its section's title and chip: "Layers". */
  title: string;
  /** How many of its rows stand with the other sections. Default 4; alone, at least 12. */
  most?: number;
  /** The rows for what is typed, '' before anything is: all that it has, or those that answer. The palette ranks them, unless
   *  they come ranked. Asked again as the words change, so an answer that comes late may be dropped. */
  find(words: string): readonly PaletteItem[] | Promise<readonly PaletteItem[]>;
  /** The rows stand in the order they come in. */
  ranked?: boolean;
};

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Its commands, run on what had the keyboard when it opened: that is made the selection first, as its own menu does (the
   *  provider's beforeOpen). Default: the ContextMenuProvider's; null for none. Every one is asked of whatever it is, so one that is
   *  for one kind of thing says by its \`enabled\` that it is off for the others. */
  registry?: MenuRegistry | null;
  /** Where each command lives, by id: { duplicate: 'Edit' }. */
  where?: Readonly<Record<string, string>>;
  /** The commands stand in sections by where each lives, in the order they come in, each with its chip; one whose commands are
   *  all off as the words are asked stands after the others, and none moves until they change. Those that \`where\` does not name stand
   *  under "Commands" as before. What was run lately then stands over them, and not in place of them. Default false. */
  sections?: boolean;
  /** What else it finds: layers, pages. */
  sources?: readonly PaletteSource[];
  /** Ids run lately, the newest first: what stands first before anything is typed. */
  recent?: readonly string[];
  /** After a row has run: keep its id in \`recent\`. */
  onRun?(item: PaletteItem): void;
  /** One line, always last while words are typed, that ⌘ ↵ runs from any row. Where the words go is yours to decide. */
  trailing?(words: string): PaletteItem | null;
  /** What stands in the empty field. Default messages.overlays.findBy. */
  placeholder?: string;
  /** Its name. Default messages.overlays.palette. */
  label?: string;
  /** Its own keys, bound at the window; they close it too. Default "⌘ K"; false binds none. */
  keys?: readonly string[] | false;
  /** Attributes of yours that your stylesheet starts from ({ 'data-app': '' }). It is drawn at the end of the body, where they
   *  are not in force: its window, its sheet and the line it leaves carry them too. Theme and density come along by themselves. */
  scope?: Readonly<Record<\`data-\${string}\`, string>>;
};

/** How well a row answers the words: its label's start, a word's start, its very key, inside, its initials, then its words and
 *  numbers and where it lives. 0 is no match. */
export function scorePaletteItem(item: Findable, words: string): number;

export const COMMAND_MESSAGES: CommandMessages;

export type CommandMessages = {
  /** The palette's name, and its field's. */
  palette: string;
  /** What stands in the field before anything is typed. */
  findBy: string;
  /** The button at the field's end while something is typed. */
  clearSearch: string;
  /** The section of the application's commands. */
  commands: string;
  /** The section of what was run lately. */
  recent: string;
  /** The name of the row of chips, and its first one. */
  sections: string;
  allSections: string;
  /** Said once typing rests: "9 found". */
  found: (count: number) => string;
  /** What nothing found says. */
  noneFound: (words: string) => string;
  /** In place of a section whose source failed, and what asks it again. */
  notSearched: (title: string) => string;
  tryAgain: string;
  /** Said, and shown for a second, as a command is run: where it is found without the palette. */
  livesIn: (where: string) => string;
  /** The lines of a row's menu. */
  run: string;
  copyName: string;
};

// Not exported: what the types above are made of.

/** What is asked of a row. The palette's rows have more. */
type Findable = {
  id: string;
  label: string;
  where?: string | undefined;
  keys?: string | undefined;
  otherKeys?: string | undefined;
  words?: string | undefined;
  disabled?: boolean | string | undefined;
};`,
  example: `function FindAnything({ registry }: { registry: MenuRegistry }) {
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const pages = [
    { id: 'page-home', label: 'Home', run: () => window.location.assign('/') },
    { id: 'page-docs', label: 'Docs', run: () => window.location.assign('/docs') },
  ];
  return (
    <CommandPalette open={open} onOpenChange={setOpen} registry={registry} where={{ duplicate: 'Edit' }}
      recent={recent}
      onRun={(item) => setRecent([item.id, ...recent.filter((id) => id !== item.id)].slice(0, 5))}
      sources={[{ id: 'pages', title: 'Pages', find: () => pages }]}
      trailing={(words) => ({ id: 'docs', label: 'Search the docs for “' + words + '”', run: () => window.location.assign('/docs?q=' + encodeURIComponent(words)) })} />
  );
}`,
  contract: [
    'Its commands are the registry’s: each command’s label (worked out for the target), its keys, its icon, enabled and checked, read for the target of the element that had the keyboard when the palette opened (registry.resolve on it, how “keyboard”), or the window’s menu target when nothing had it. That thing is made the selection first, as its own menu does. A command off for that target is listed after the rest, off, its reason on rest; ↵ or a press on it runs nothing and says the reason.',
    'Running a row closes the palette, returns focus to what had it, then runs the row (a command with its target), so a dialog it opens returns focus there; for a second messages.overlays.livesIn(where) is said, and shown where the panel stood, for a command that `where` names. The line that is always last is not told to onRun.',
    'Ranking: the label’s start (“ali” finds Align left), then a word’s start, then its very key typed out (“ctrl d”), then inside the label, then the initials (“bf” finds Bring forward), then the item’s words and where it lives; within a score, recent first, then the shorter label; the rows that are off last. The section with the best row stands first. Sources that come ranked keep their order.',
    'Before anything is typed: up to six recent rows in place of the commands, or, with none, the first six commands; then each source’s rows for "" (its own choice of what to show), at most `most` each, 4 by default.',
    'Sections: All shows every section at its most; a chip or ⇥ narrows to one section (twelve rows, or its `most` if that is more), its title shown in the field; ⇧ ⇥ walks back, and both go round; ⌘ 1 is All, ⌘ 2 to ⌘ 9 the chips after it.',
    'With sections, the commands stand under the place each lives in, each with its chip, and what was run lately stands over them; a command that is on carries a tick (checked). They stand in the order their commands come in, and a section in which nothing can be done, of the commands or of a source, after those in which something can. That order is settled as it opens and as other words are typed or another section is chosen; until then a section keeps its place, whatever comes on, goes off or comes late, and one that was not there stands under them. So do the rows of a section (of a source that comes ranked, as it gives them): one that comes since stands under them, past its most if need be, and so does what can be done where nothing that stood can any more. The chips keep their places.',
    'Asynchronous sources answer as they come, each under what was there, so that nothing in sight moves: their section keeps the rows that still answer and holds places of 34 px for the rest, drawn as skeletons after 120 ms. The panel never grows narrower while it is open; a stale answer (words typed since) is dropped.',
    'The trailing line is yours and optional: POP UI sends nothing anywhere. With one given, it stands last whenever words are typed; ⌘ ↵ runs it from any row, and ↵ once nothing else answers.',
    'It is a modal layer: everything behind is inert, Esc clears the words and a second Esc closes, the scrim closes, focus is held in the field.',
    'Never: a row on two lines at a desk; a command run before the palette has closed: an onOpenChange that keeps it open drops what was chosen.',
  ],
  states: [
    { state: 'rest', shows: 'Open: the field with its placeholder, the chips, and the recent rows or the first commands.' },
    { state: 'hover', shows: 'The row under the pointer becomes the row in hand: the well’s hover fill.' },
    { state: 'focus', shows: 'Focus stays in the field (a combobox), whose caret says so; the row in hand is the active descendant, drawn with the hover fill.' },
    { state: 'disabled', shows: 'A command off for the target: the row in the disabled ink, last in its section (one that goes off while the words are the same stays where it stands), its reason on rest.' },
    { state: 'loading', shows: 'A source still answering: after 120 ms, skeleton rows of 34 px in its section; the width holds.' },
    { state: 'error', shows: 'A source that failed: one quiet line in its section, “Pages could not be searched”, with Try again, a row that ↵ or a press runs; the rest still answer.' },
  ],
  keys: [
    { keys: '⌘ K', does: 'Open the palette (again: close it).' },
    { keys: '↑ ↓', does: 'The row before or after, and round; held, it stops at the ends.' },
    { keys: 'PgUp PgDn', does: 'As many rows back or on as are in sight, less one.' },
    { keys: '↵', does: 'Run the row in hand; one that is off says why.' },
    { keys: '⌘ ↵', does: 'Run the trailing line, whatever row is in hand.' },
    { keys: '⇥', does: 'Narrow to the next section; from the last, back to All.' },
    { keys: '⇧ ⇥', does: 'The section before; from All, the last.' },
    { keys: '⌘ 1 … ⌘ 9', does: 'Choose a chip by its place, All the first.' },
    { keys: '⌫', does: 'In an empty field that is narrowed: back to All.' },
    { keys: '⇧ F10', does: 'The menu of the row in hand. So does the Menu key.' },
    { keys: 'Esc', does: 'Clear the words; with none, close and return focus.' },
  ],
  pointer: [
    'Hover a row: it is in hand. Press it: it runs.',
    'Press a chip: that section. Press the scrim: closed.',
    'Wheel: scrolls the list.',
    'Right click inside: the field’s text menu in the field; on a row, its two lines (Run, Copy its name); never the browser’s.',
  ],
  touch: [
    'A full sheet, opened by a button of yours: the field at its top with 16 px words and the focus, the chips one scrolling row, rows of at least 48 px; a tap runs; a finger held on a row opens its menu; pulled down, closed.',
    'Keys are not shown there, nor said; where a row lives stays.',
  ],
  a11y: {
    role: 'A modal dialog holding a combobox (the APG Combobox pattern with a listbox popup) and a listbox of options grouped by section (role group named by its title).',
    name: 'The dialog and the field by `label`, default messages.overlays.palette; the field’s placeholder is not its name.',
    says: 'The field is a combobox “Find” in a dialog “Find”. Each option’s name is its label, its keys by their names and where it lives (“Align left, Option A, Arrange”), with its place among them all; a reason as its description. Politely: the count of rows found once typing has rested 300 ms, and, as a command runs, where it lives.',
    notes: [
      'Focus held in the field; returned on close to what had it.',
      'Reduced motion: it appears without scaling.',
    ],
  },
  tokens: [
    '--pu-scrim',
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-xl',
    '--pu-corner-shape',
    '--pu-well-hover',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-field',
    '--pu-icon-md',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-open-scale',
    '--pu-ease-out',
    '--pu-z-modal',
    '--pu-command-top',
    '--pu-command-least',
    '--pu-command-most-h',
    '--pu-command-radius',
    '--pu-command-field',
    '--pu-command-row',
    '--pu-command-scrim',
  ],
  doDont: [
    { do: 'List the registry’s commands, so the palette, the menus and the keys are one act.', dont: 'Write a second list of commands for the palette.' },
    { do: 'Give a trailing line that keeps what was typed useful (search the docs, ask your own service).', dont: 'Leave a person with “No results” and words that go nowhere.' },
    { do: 'Return focus before running, so a dialog the command opens returns there.', dont: 'Run a command under the open palette.' },
  ],
  size: 53889,
};
