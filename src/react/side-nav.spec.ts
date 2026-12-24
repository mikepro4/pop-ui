import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'SideNav',
  family: 'shell',
  release: '0.3',
  entry: '/draft',
  exports: [
    'SideNav',
    'SideNavItem',
    'SideNavGroup',
    'SideNavProps',
    'SideNavShell',
    'useSideNavShell',
    'SideNavRange',
    'SideNavShellProps',
    'PlaceState',
    'PLACES_MESSAGES',
    'PlacesMessages',
  ],
  purpose: 'The application’s places beside its main area: a head of your own (a workspace switcher), Find, groups of places (a few fixed ones, then a growing list with its add), and a foot. It folds to a 48 px rail of icons by its shell’s own width, and under 640 px gives way to what you give for a phone (a TabBar).',
  anatomy: [
    { part: 'Side', measure: '232 px whole; 10 px 8 px of padding; groups 12 px apart; the window ground (the main area is the raised panel beside it)' },
    { part: 'Head', measure: 'Your node (a workspace switcher) and the fold IconButton (28 px) at its end' },
    { part: 'Find', measure: 'A 28 px button on the well: the search icon, its word, and its key at the end' },
    { part: 'Item', measure: '28 px (touch 44), 1 px apart, 9 px in at the start and 8 at the end, radius --pu-radius-control; a 14 px icon in ink 3 or your picture (a project’s), 8 px, the label 12 px weight 450 in ink 2, a count at the end in 11 px ink 3 tabular; current: the fill 3 with the label and icon in ink 1' },
    { part: 'Group head', measure: 'Its label 11 px in ink 3 and its add (a 20 px IconButton) at the end' },
    { part: 'Rail', measure: 'Folded: the large control plus 16 px (48 px compact, 56 comfortable, 68 touch), items as squares of that control (32 px compact) with their icon, or their first letter without one, labels hidden from sight but kept as names; the head and the foot stand in a column. What of them belongs to one form carries data-pu-side="whole" or "rail"' },
  ],
  api: `import type { JSX, MouseEvent as ReactMouseEvent, ReactNode, Ref } from 'react';
// IconLike, MenuEntry: see Menu.
// Commit: see useValue.
// RenderProp: see Value.

/** The side, and SideNav.Shell (also the named export SideNavShell: a server component reaches a client component's parts
 *  only by their own names). */
export const SideNav: typeof SideNavPart & {
  Shell: typeof SideNavShell;
};

export type SideNavItem = {
  /** Its own in the whole side. */
  id: string;
  label: string;
  /** Without one (or a picture) its first letter stands for it in a rail. */
  icon?: IconLike;
  /** In the icon's place: a project's picture, a face. */
  picture?: ReactNode;
  /** Its address. The place is then a link and opens as every link does; without one it is a button. */
  href?: string;
  /** How many it holds, at its end. */
  count?: number;
  /** What is new in it: how many, or a dot. */
  badge?: number | 'dot';
  /** Its own menu. A link's then begins with "Open in a new tab"; a link with no menu here keeps the browser's. */
  menu?: readonly MenuEntry[];
  /** Renamed where it stands, by F2 or its menu: one commit. */
  onRename?(commit: Commit<string>): void;
  /** true, or the reason it cannot be gone to, said and shown on rest. */
  disabled?: boolean | string;
};

export type SideNavGroup = {
  id: string;
  /** Its heading, which names its list too. */
  label?: string;
  items: readonly SideNavItem[];
  /** A + at the end of its heading. */
  add?: {
    label: string;
    keys?: string;
    onAdd(): void;
  };
  /** The one group that takes the room that is left and scrolls alone: a long list of projects. */
  grow?: boolean;
  /** Places still to come: as many quiet rows after its items. */
  loading?: number;
};

export type SideNavProps = {
  /** Names the navigation: "Studio". Not shown. */
  label: string;
  /**
   * At its head: a workspace's switcher. What of it (or of the foot) belongs to one form alone carries
   * data-pu-side="whole" or data-pu-side="rail", and is right before any script has run.
   */
  head?: ReactNode;
  /** The find: a button that opens the consumer's own, with its key beside it. */
  find?: {
    label: string;
    keys?: string;
    onFind(): void;
  };
  groups: readonly SideNavGroup[];
  /** The place one is at, by its id. */
  current: string | null;
  /**
   * A place was pressed. A link is followed by the browser (or by a router's own link, given as \`render\`) all the same,
   * unless this prevents the event's default. A press that opens a link elsewhere (⌘, ⇧, the middle button) is not told.
   */
  onNavigate?(id: string, event: ReactMouseEvent<HTMLElement>): void;
  /** Draws a link in the place of <a>: render={<Link href="" />}, or a function of its props. */
  render?: RenderProp<PlaceState>;
  foot?: ReactNode;
  /** Forces the rail (true) or the whole (false). Left out: its shell's width decides, then a person's own fold. */
  folded?: boolean;
  /** A person folded it or opened it. */
  onFold?(folded: boolean): void;
  /** The key the application folds it by, shown with the button: "⌘ \\". */
  foldKeys?: string;
  /** The side's own menu: on its ground, and by ⇧ F10 on a control of it that has none (a link keeps the browser's). */
  menu?: readonly MenuEntry[];
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export function SideNavShell(props: SideNavShellProps): JSX.Element;

/** Inside a SideNavShell: how it stands, and its fold, for the application's own key. */
export function useSideNavShell(): SideNavShellApi;

/** How the shell stands by its width: the side whole, the side as a rail, or the phone's part in its place. */
export type SideNavRange = 'whole' | 'rail' | 'phone';

export type SideNavShellProps = {
  /** A SideNav. */
  side: ReactNode;
  /** The main area, the raised panel beside the side. It is the page's \`main\` and scrolls by itself. */
  children: ReactNode;
  /** The shell's own width (px) from which the side stands whole. Default 1220. */
  wholeFrom?: number;
  /** The shell's own width (px) under which \`phone\` stands at the foot in the side's place. Default 640. */
  phoneUnder?: number;
  /**
   * What a phone has in the side's place, at the foot: a TabBar of the places gone to all day. With none the side stays, as
   * a rail, however narrow the shell: no application is left without a way to its places. (One that has such a way in its
   * main area gives an empty one: \`<></>\`.)
   */
  phone?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** What \`render\` draws a place's link from. */
export type PlaceState = {
  id: string;
  href: string;
  current: boolean;
};

export const PLACES_MESSAGES: PlacesMessages;

export type PlacesMessages = {
  /** The tab bar's name, when it is given no label. */
  places: string;
  /** The fold button of a side that is whole, and of one that is a rail. */
  foldSide: string;
  openSide: string;
  /** Said once, as a person folds the side or opens it. */
  sideFolded: string;
  sideOpened: string;
  /** A place with how many it holds: "Northwind, 42". */
  counted: (name: string, count: number) => string;
  /** What is new in a place, after its name: how many, or a dot that gives no number. */
  newCount: (count: number) => string;
  news: string;
  /** The line of a place's menu, the field its name is typed in, and what the commit is called. */
  rename: string;
  /** The first line of a link's own menu, which stands where the browser's would. */
  openInTab: string;
  /** The tool rail's name one level down: "Effects tools". */
  toolsOf: (name: string) => string;
  /** What a tool that holds others says of them. */
  moreTools: (count: number) => string;
};

// Not exported: what the types above are made of.

function SideNavPart(props: SideNavProps): JSX.Element;

type SideNavShellApi = {
  /** Null until the shell has been measured (on a server, and in the browser's first drawing). */
  range: SideNavRange | null;
  folded: boolean;
  /** Folds the side or opens it, as its own button does: kept until the shell's width crosses into another range. */
  fold(folded: boolean): void;
};`,
  example: `function App({ children, go }: { children: ReactNode; go: (id: string) => void }) {
  const [current, setCurrent] = useState<string | null>('home');
  const visit = (id: string) => { setCurrent(id); go(id); };
  const places = [{ id: 'home', label: 'Home', icon: HomeIcon }, { id: 'templates', label: 'Templates', icon: GridIcon }];
  return (
    <SideNav.Shell phone={<TabBar items={places} value={current} onSelect={visit} />} side={
      <SideNav label="Studio" current={current} onNavigate={visit}
        find={{ label: 'Find', onFind: () => go('find') }}
        groups={[
          { id: 'places', items: places },
          { id: 'projects', label: 'Projects', grow: true, add: { label: 'New project', onAdd: () => go('new') },
            items: [{ id: 'northwind', label: 'Northwind', icon: FolderIcon, count: 42 }] },
        ]} />
    }>
      {children}
    </SideNav.Shell>
  );
}`,
  contract: [
    'SideNav.Shell stands by its own width, never the window’s: the side whole from wholeFrom (1220 px), a rail under it, the phone’s part under phoneUnder (640 px). The stylesheet works it out, so a server’s page is right before a script has run.',
    'A person’s own fold (the fold button, or useSideNavShell().fold) wins until the shell crosses into another range; then the width decides again. folded given forces it.',
    'Under phoneUnder, where `phone` is given, the side is hidden and the shell shows `phone` at the foot. Without `phone` the rail stays, however narrow the shell.',
    'The keys of the fold (foldKeys), of Find and of a group’s add are shown and not bound: hear them yourself.',
    'An item with href is a link with aria-current="page" when current; without, a button. Both call onNavigate; a link is followed too, unless that prevents the event’s default, and a press that opens it elsewhere (⌘, ⇧, the middle button) is not told.',
    'Folded, every item keeps its accessible name (the label is visually hidden, not removed) and shows it in a tooltip at its end side; counts are not shown, and what is new (badge) is a 5 px dot.',
    'The growing group (grow) scrolls on its own; the head, Find and the foot stay. Where even the other groups have no room, all the groups scroll together.',
    'An item with onRename is renamed where it stands, by F2 or its menu: ↵ or leaving the field sends one commit, Esc puts the name back.',
  ],
  states: [
    { state: 'rest', shows: 'Items in ink 2 with icons in ink 3; the current item at the fill 3 in ink 1.' },
    { state: 'hover', shows: 'An item at the well’s hovered fill with its label and icon in ink 1, in 140 ms.' },
    { state: 'pressed', shows: 'An item takes the press fill at once.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the focused item.' },
    { state: 'disabled', shows: 'An item off in the disabled ink, with its reason, when given as words, on rest.' },
    { state: 'loading', shows: 'A group’s `loading`: as many quiet rows of an item’s height after its items, its list aria-busy.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'Focus to the item before or after, through every group (one tab stop per group).' },
    { keys: 'Home', does: 'Focus to the first item of the side.' },
    { keys: 'End', does: 'Focus to the last item of the side.' },
    { keys: '↵', does: 'Go to the focused place; while a name is typed, keep it.' },
    { keys: 'F2', does: 'Rename the focused item, with onRename (not in the rail).' },
    { keys: 'Esc', does: 'While a name is typed: put it back.' },
    { keys: '⇧ F10', does: 'The focused item’s menu; on a control with none, the side’s `menu`; on a link with none, the browser’s.' },
  ],
  pointer: [
    'Press an item: go there. Press a group’s add: its onAdd.',
    'Press the fold button: the rail, or whole again.',
    'Rest 350 ms on a folded item: its name; on a whole one, only when its words are cut or it is off.',
    'Right click an item with a menu or onRename: that menu, a link’s beginning with Open in a new tab. A link with neither keeps the browser’s own menu. On the side’s ground: the side’s `menu`.',
  ],
  touch: [
    'Under 640 px of the shell the side gives way to its `phone` at the foot, a TabBar of the places; above it the side is drawn at touch density, items 44 px (52 in the rail).',
    'A long press (450 ms) on an item with a menu of its own, or on the side’s ground: that menu.',
  ],
  a11y: {
    role: 'navigation (nav) named by `label`, holding lists of links or buttons; a group’s label names its list; the shell’s main area is the page’s main.',
    name: '`label`; each item by its label (also folded), its count and what is new said after (“Northwind, 42, 3 new”).',
    says: 'The current place has aria-current="page"; the reason an item is off is its description. Folding or opening the side by its button is said in a polite live region: “Side folded”, “Side open”.',
    notes: [
      'Folded items keep their names (visually hidden labels), so a reader hears the same list folded or whole.',
      'Reduced motion: folding without movement.',
    ],
  },
  tokens: [
    '--pu-ground',
    '--pu-fill-3',
    '--pu-well',
    '--pu-press',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-control-md',
    '--pu-control-lg',
    '--pu-radius-control',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-icon-md',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-sidenav-whole',
    '--pu-sidenav-rail',
    '--pu-sidenav-whole-from',
    '--pu-sidenav-phone-under',
    '--pu-sidenav-dot',
    '--pu-sidenav-apart',
    '--pu-sidenav-now',
    '--pu-sidenav-edge',
    '--pu-sidenav-lead',
    '--pu-sidenav-row',
  ],
  doDont: [
    { do: 'Fold the side by the shell’s own width and keep a person’s fold until the range changes.', dont: 'Fold it by the window’s width, or reset a person’s fold on every resize.' },
    { do: 'Give each place an icon or a picture, so that the rail tells them apart.', dont: 'Leave two places with the same first letter to stand by it alone.' },
  ],
  size: 38725,
};
