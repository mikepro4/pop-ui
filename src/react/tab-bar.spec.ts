import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'TabBar',
  family: 'shell',
  release: '0.2',
  entry: '/react',
  exports: [
    'TabBar',
    'TabBarItem',
    'TabBarProps',
    'PlaceState',
    'PLACES_MESSAGES',
    'PlacesMessages',
  ],
  purpose: 'The phone’s places at the foot of the screen, up to five, each an icon over its word, all of one width: where one is in the application, or which sheet of the editor is open. Distinctly unlike the tool rail above it, which holds what can be done with the thing in hand.',
  anatomy: [
    { part: 'Bar', measure: '49 px tall over the home strip (its height plus --pu-safe-bottom); padding 8 px plus the safe sides; the window ground; a straight hairline along its top across the whole width', note: 'A full-width bar with square ends, so its line is straight' },
    { part: 'Item', measure: 'All of one width, 8 px apart; the icon over the word, 1 px between; the whole item is the target, 49 px tall' },
    { part: 'Icon', measure: '24 px, ink 3; ink 1 when chosen or open' },
    { part: 'Word', measure: '13 px weight 500, line 16 px, one line cut with an ellipsis; ink 3, ink 1 when chosen or open' },
    { part: 'Open', measure: 'The place one is at, or the item whose sheet is open: a 56 × 30 px pill of --pu-fill-chosen behind its icon', note: 'One step of fill: never a bar along an edge' },
    { part: 'Badge', measure: 'A count (Badge) or an 8 px dot hung at the icon’s top end, out of the flow' },
  ],
  api: `import type { JSX, MouseEvent as ReactMouseEvent, Ref } from 'react';
// IconLike: see Menu.
// RenderProp: see Value.

export function TabBar(props: TabBarProps): JSX.Element;

export type TabBarItem = {
  id: string;
  /** One word: it is cut where it has no room, never on two lines. */
  label: string;
  icon: IconLike;
  /** Its address. The place is then a link and opens as every link does. */
  href?: string;
  /** The id of the sheet it opens. It is then a button that says whether that is open. */
  controls?: string;
  /** What is new in it: how many, or a dot. */
  badge?: number | 'dot';
  /** Its badge in the key colour: what is in hand has keys there. */
  tone?: 'key';
  /** true, or the reason it cannot be gone to, shown over it as it is pressed. */
  disabled?: boolean | string;
};

export type TabBarProps = {
  /** Up to five. A sixth is not drawn: it belongs in a sheet of your own behind the fifth. */
  items: readonly TabBarItem[];
  /** The place one is at, or the item in hand. */
  value: string | null;
  /** The item whose sheet is open now. */
  open?: string | null;
  /**
   * An item was pressed: go there, open its sheet, or lower it when it is the open one. A link is followed by the browser
   * (or by a router's own link, given as \`render\`) all the same, unless this prevents the event's default.
   */
  onSelect(id: string, event: ReactMouseEvent<HTMLElement>): void;
  /** Names the bar. Default: "Places". Not shown. */
  label?: string;
  /** Draws a link in the place of <a>: render={<Link href="" />}, or a function of its props. */
  render?: RenderProp<PlaceState>;
  className?: string;
  ref?: Ref<HTMLElement>;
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
};`,
  contract: [
    'A press on an item calls onSelect(id); what it means (go to a place, open or close a sheet) is yours. Pressing the open item again calls it too: lower its sheet then.',
    'An item with href is a link with aria-current="page" when chosen; followed by the browser unless onSelect prevents the event’s default; a press with ⌘, ⇧ or the middle button is the browser’s alone. An item with controls is a button with aria-expanded and aria-controls the sheet.',
    'At most five items: a sixth warns in development and is not drawn (put the others in a sheet of your own behind the fifth).',
    'Distinct from the tool rail: the tab bar is where one is (icon over word, equal widths), the rail what can be done (filled chips, icon beside word, scrolling).',
    'The bar’s items end where the safe inset at the foot begins.',
  ],
  states: [
    { state: 'rest', shows: 'Icons and words in ink 3; the item of `value` in ink 1.' },
    { state: 'hover', shows: 'The item in ink 2 (a mouse).' },
    { state: 'pressed', shows: 'The item’s icon pill shows the press fill at once; nothing scales.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring round the whole item, inside the bar.' },
    { state: 'disabled', shows: 'The item in the disabled ink; a press shows the reason, when given as words, over it for 1,400 ms.' },
    { state: 'keyed', shows: 'tone="key": the item’s count or dot in the key colour.' },
  ],
  keys: [
    { keys: '← →', does: 'Focus to the item before or after, going round at the ends (one tab stop for the bar).' },
    { keys: 'Home', does: 'Focus to the first item.' },
    { keys: 'End', does: 'Focus to the last item.' },
    { keys: '↵', does: 'Press the focused item.' },
    { keys: 'Space', does: 'Press the focused item, a link too.' },
  ],
  pointer: [
    'A mouse presses an item as a finger does (a phone’s layout in a narrow window).',
    'Rest on an item whose word is cut: the whole word; on one that is off: the reason.',
    'Right click on a link: the browser’s own menu. On a button: nothing of its own; what is round the bar answers, never the browser’s.',
  ],
  touch: [
    'Its measures are a phone’s and the same in every scope: 49 px over the home strip, items 8 px apart.',
    'A long press (450 ms) on a button: its name over it for 1,400 ms, unless a context-menu provider has a menu for it. On a link it is the system’s.',
  ],
  a11y: {
    role: 'A navigation region (nav) of links or buttons for places; as soon as one item has controls, a toolbar, that item a button with aria-expanded and aria-controls.',
    name: '`label`, default messages.places.places; each item by its word.',
    says: 'A badge after the word: “Inbox, 3 new”, for a dot “Inbox, new”. The place one is at has aria-current="page"; the reason an item is off is its description.',
    notes: [
      'Reduced motion: the pill appears without a fade.',
    ],
  },
  tokens: [
    '--pu-ground',
    '--pu-line',
    '--pu-hairline',
    '--pu-fill-chosen',
    '--pu-press',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-safe-bottom',
    '--pu-safe-left',
    '--pu-safe-right',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-icon-lg',
    '--pu-radius-round',
    '--pu-focus-ring',
    '--pu-tabbar-h',
    '--pu-tabbar-pill-w',
    '--pu-tabbar-pill-h',
    '--pu-tabbar-icon',
    '--pu-tabbar-type',
    '--pu-tabbar-dot',
  ],
  doDont: [
    { do: 'Keep the tab bar for places or the editor’s sheets, five at most.', dont: 'Put actions (Add, Export) in the tab bar: they belong in the tool rail or the bar.' },
    { do: 'Show the open sheet by a pill of fill behind the icon.', dont: 'Draw a bar along the top edge of the item.' },
  ],
  size: 13699,
};
