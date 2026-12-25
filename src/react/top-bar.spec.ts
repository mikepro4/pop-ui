import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'TopBar',
  family: 'shell',
  release: '0.3',
  entry: '/draft',
  exports: [
    'TopBar',
    'TopBarAdd',
    'TopBarAction',
    'TopBarProps',
    'TopBarShed',
  ],
  purpose: 'The editor’s one bar, 40 px (56 under touch): at its start your mark in the main menu’s button, where the piece lives and its title with its state; in its middle the adding (one filled Add… and the kinds added all day beside it); at its end the zoom, your mode switch and your actions. As the bar narrows its parts leave in a fixed order into the main menu, and what stays keeps its place.',
  anatomy: [
    { part: 'Bar', measure: '40 px tall compact, 48 comfortable, 56 touch; radius --pu-radius-asset; the panel ground with the floating shadow (in an EditorShell the shell draws both); 6 px in at each end; three clusters 12 px apart' },
    { part: 'Start', measure: 'The main menu’s button (28 px: your mark and a 12 px chevron in ink 3), then the place in ink 3 (with onPlace a button 28 px tall, 6 px round its words) and a slash in the disabled ink, then the title 12 px weight 550 in ink 1, cut first when room runs out and 2 px at the least from what is pressed beside it, then the status (the saved dot, a readiness badge) or Not saved', note: 'Not saved: an 18 px pill of --pu-key-soft (the key colour at 16%) with its words in the key colour, 11 px' },
    { part: 'Middle', measure: 'Add…: 28 px, 9 px in before its 12 px plus and 12 px after its word, radius --pu-radius-control, --pu-accent-fill under a word of 12 px weight 600 in --pu-on-accent; the kinds beside it as 28 px IconButtons 4 px apart', note: 'Add… stands in the middle of the bar and the kinds hang off its end, so it does not move when they leave' },
    { part: 'End', measure: 'The parts that can leave (the zoom, the actions that are not kept) stand furthest from the bar’s end; the mode and the kept actions stand at the end, 6 px apart, so they never move' },
    { part: 'Shedding', measure: 'By the bar’s own width: the place under 1100 px, the kinds under 980, the zoom under 880, the actions not kept under 800, Add…’s word under 700 (Add… becomes a 28 px square with its plus). `shed` sets other widths; where parts would still run into one another, more leave, in the same order' },
    { part: 'Phone', measure: '44 px tall: back (with onBack), the title (17 px weight 600 under touch) with its state under it in 13 px, More (the main menu, a sheet under touch), the first kept action; visiting: Not saved under the title, Save to my project in the action’s place' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// IconLike, MenuEntry: see Menu.
// Commit: see useValue.

export function TopBar(props: TopBarProps): JSX.Element;

/** A kind added all day, beside Add…: one press adds it. */
export type TopBarAdd = {
  id: string;
  label: string;
  icon: IconLike;
  /** As the key table writes it: "T". */
  keys?: string;
  more?: string;
  onAdd(): void;
  /** true, or the reason (a frame that takes nothing). */
  disabled?: boolean | string;
  /** Its own button and flyout instead: drawn in its place. */
  render?: ReactNode;
};

/** A button at the end (Share, Export). keep: it never leaves the bar. */
export type TopBarAction = {
  id: string;
  node: ReactNode;
  keep?: boolean;
  /** Its line in the main menu once it has left the bar. */
  menuLine?: MenuEntry;
};

export type TopBarProps = {
  /** The consumer's mark, in the main menu's button. */
  logo?: ReactNode;
  /** The main menu's lines; what the bar sheds is added at their top. */
  menu: readonly MenuEntry[];
  /** Where the piece lives, before the title: a project's name. */
  place?: string;
  /** A press on the place (its projects, its folder): the place is then a real button, named by its own words. It is
   *  given the button, to open a menu or a list at it. Once the place has left the bar, and in the phone's form, it is
   *  the first line of the main menu, and what is given is that menu's button. */
  onPlace?(button: HTMLElement): void;
  /** What that press opens, for a reader to say of the button (its aria-haspopup). Left out, nothing is said of it. */
  placeOpens?: 'menu' | 'listbox' | 'dialog';
  title: string;
  /** Renamed in place (a press on the title): one commit. */
  onRename?(commit: Commit<string>): void;
  /** In the saved dot's place: the saved dot, a readiness badge. */
  status?: ReactNode;
  /** Opened from somebody's link: Not saved instead of status, and Save to my project at the end. */
  visiting?: {
    from?: string;
    onSave(): void;
  };
  /** Add…, the middle's one filled button. Left out: no middle. \`onAdd\` is given the button itself, to open a library
   *  or a menu at it. \`disabled\`: true, or the reason (a frame that takes nothing), said in its tooltip. \`more\`: what it
   *  adds, said in the tooltip in the place of its label while the word itself is in the button; once the word has left
   *  the bar, the tooltip is the label again. */
  add?: {
    onAdd(button: HTMLElement): void;
    open?: boolean;
    keys?: string;
    label?: string;
    more?: string;
    disabled?: boolean | string;
  };
  adds?: readonly TopBarAdd[];
  /** The consumer's choice of mode (a Segmented): it stands at the end and never moves. */
  mode?: ReactNode;
  /** The zoom read-out. */
  zoom?: ReactNode;
  /** The zoom's line in the main menu once it has left the bar. */
  zoomLine?: MenuEntry;
  actions?: readonly TopBarAction[];
  /** The bar's widths under which each part leaves. Default 1100, 980, 880, 800, 700. Where parts would still run into
   *  one another (longer words, a finger's targets), more leave, in the same order. */
  shed?: TopBarShed;
  /** In the phone's form: its back button. */
  onBack?(): void;
  /**
   * Its form: the desk's bar or the phone's. Left out, the room decides, never the pointer: inside an EditorShell the
   * shell's form; alone, its own box (the phone's form under 640 px, as the shell measures). The density sets the sizes
   * either way (a desk's bar under a finger: 56 px with 44 px targets and every part still there).
   */
  form?: 'desk' | 'phone';
  /** Default: the frame's word for a bar. */
  label?: string;
  className?: string;
};

/** Which parts leave, under which bar widths. */
export type TopBarShed = Partial<Record<'place' | 'adds' | 'zoom' | 'actions' | 'addWord', number>>;`,
  contract: [
    'Its middle only adds: Add… calls add.onAdd with its button, to open a library or a menu at it; each kind beside it calls its onAdd at one press. Nothing in it is armed or chooses a tool.',
    'Shedding is measured on the bar’s own width in a fixed order: the place, then the kinds, then the zoom, then the actions not kept, then Add…’s word. A part that leaves becomes a line at the top of the main menu: the place its name (a line to press with onPlace), a kind its label, icon and key, the zoom its zoomLine, an action its menuLine. Without that line the zoom or the action cannot be reached (an action’s is warned of in development).',
    'The keys of add, of each kind and ⌘ S are shown and not bound: hear them yourself.',
    'What stays keeps its place as the bar sheds: the start is anchored at the start, Add… stands in the middle of the bar, and at the end the parts that can leave stand furthest from the end while the mode and the kept actions stand at it.',
    'Visiting a piece opened from somebody’s link: Not saved stands where the status stands and Save to my project (the chosen tone) takes the place of the kept actions; a press calls visiting.onSave.',
    'With onRename, a press on the title renames it in place: ↵ or leaving the field sends one commit, trimmed, unless it is empty or the same; Esc puts it back.',
    'The place is plain words; with onPlace it is a button, and a press calls onPlace with it, to open a menu or a list at it. Shed, or in the phone’s form, it is a line of the main menu that calls onPlace with that menu’s button.',
    'Its form comes of the room, never the pointer: an EditorShell’s form, or alone its own box, the phone’s bar under 640 px or where even the shed bar has no room; `form` settles it. In the phone’s bar More holds the kinds and the other actions; `mode`, `zoom` and `add` are not drawn there.',
  ],
  states: [
    { state: 'rest', shows: 'The three clusters at their places; the status after the title.' },
    { state: 'hover', shows: 'A part one step of fill in 140 ms; Add… on --pu-accent-fill-hover.' },
    { state: 'pressed', shows: 'A part at the press fill; Add… gives to 0.97 in 90 ms (not under touch), and with add.open holds its hover fill.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside a part; on Add… a ring of --pu-on-accent inside its edge, since the accent ground would hide an accent ring.' },
    { state: 'disabled', shows: 'Add… or a kind at 40%, with its reason, when given as words, in its tooltip.' },
  ],
  keys: [
    { keys: '← →', does: 'Inside a cluster (a toolbar): focus to the part before or after, stopping at its ends.' },
    { keys: '↵', does: 'While the title is typed: keep it.' },
    { keys: 'Esc', does: 'While the title is typed: put it back.' },
    { keys: '⇧ F10', does: 'With focus on the bar itself (by script), in the desk’s form: the main menu’s lines.' },
  ],
  pointer: [
    'Press the main menu’s button: the main menu, the shed parts at its top.',
    'Press the title: rename it in place (with onRename).',
    'Press the place (with onPlace): onPlace, with its button.',
    'Press Add…: add.onAdd; press a kind: its onAdd.',
    'Rest 350 ms on a kind or Add…: its name and key; on the title, the whole of it; on the main menu, which shed parts it now holds.',
    'Right click on the desk’s bar, but not on a button of it: the main menu’s lines at the pointer; inside a context-menu provider, the registry’s menu for a bar.',
  ],
  touch: [
    'At a desk’s width under a finger it is the desk’s bar, 56 px with 44 px targets.',
    'The phone’s bar: 44 px with back, the title and its state, More and the first kept action, each a 44 px target, 8 px apart. The kinds are the first lines of More’s sheet, after the place when it takes a press.',
  ],
  a11y: {
    role: 'A region named by `label` (an application may have its own banner), in the desk’s form holding three toolbars: the start and the end, named as the bar is, and the adding, named “Add”.',
    name: '`label`, default messages.frame.bar; the main menu’s button by messages.frame.mainMenu.',
    says: 'The title is named “Spring launch, in Northwind”, visiting “Spring launch, in Northwind, Not saved”; a status is your own node and names itself. Nothing is announced as a part leaves the bar.',
    notes: [
      'The title is a button with onRename, else a heading of level 1. The place is a button with onPlace, named by its own words, else plain text; placeOpens says what it opens (aria-haspopup). Add… says aria-expanded by add.open.',
      'Reduced motion: nothing animates as parts leave.',
    ],
  },
  tokens: [
    '--pu-shell-bar',
    '--pu-ground-panel',
    '--pu-line',
    '--pu-control-md',
    '--pu-radius-asset',
    '--pu-radius-control',
    '--pu-accent',
    '--pu-key',
    '--pu-key-soft',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-type',
    '--pu-type-sm',
    '--pu-focus-ring',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-safe-top',
    '--pu-topbar-pad',
    '--pu-topbar-gap',
    '--pu-accent-fill',
    '--pu-accent-fill-hover',
    '--pu-on-accent',
    '--pu-focus-ring-on-accent',
    '--pu-topbar-phone',
    '--pu-topbar-h',
  ],
  doDont: [
    { do: 'Keep the middle for adding: Add… and the kinds added all day.', dont: 'Fill the middle with tools or modes.' },
    { do: 'Mark keep only the action that must always be there.', dont: 'Mark every action keep, so that none can leave.' },
    { do: 'Give the zoom a zoomLine and every action a menuLine.', dont: 'Let a part disappear with no way to reach it.' },
  ],
  size: 33983,
};
