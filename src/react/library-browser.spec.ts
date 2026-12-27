import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LibraryBrowser',
  family: 'looking',
  release: '0.3',
  entry: '/draft',
  exports: [
    'LibraryBrowser',
    'LibraryKind',
    'LibraryItem',
    'LibraryView',
    'LibraryBrowserProps',
    'LibraryAnswer',
    'LibraryMoreState',
    'LibraryPictureState',
    'LibraryControl',
    'LibraryControls',
    'LibraryFilter',
    'LibraryGroup',
    'LibraryKindGroup',
    'LibraryPlace',
    'useOverlay',
    'OverlayOptions',
  ],
  purpose: 'The whole window as a place to browse what can be added: kinds on a rail with their counts, a search across everything, groups and filters, cards of at least 248 px, details on Space with the item large, a press to add. Or a popover for picking one thing. The items, their pictures and their details are the consumer’s.',
  anatomy: [
    { part: 'Over', measure: 'The whole window: the page under it dimmed (near-black at 62%) and blurred 8 px; the sheet 20 px from the top and bottom, 24 from the sides', note: 'Opens in 200 ms from 0.97 on the out curve; closes in 100 ms' },
    { part: 'Sheet', measure: 'Radius 16, the panel ground, the floating shadow; columns rail · main' },
    { part: 'Rail', measure: '208 px, where there is more than one kind; rows of 32 px, 2 px apart, padding 12 × 8; a 20 px tile for the kind’s icon (in its kind hue only when open, on that hue’s tint over the raised ground), the label at 12 px weight 500, the count at 10.5 px in ink 3, tabular', note: 'Under 800 px of window: 56 px of icons, each named in its tooltip' },
    { part: 'Head', measure: 'A 28 px search on the well (`placeholder`, or “Search shapes” by the open kind) and Close (24 px IconButton, Esc)' },
    { part: 'Bar', measure: 'The open kind’s groups as chips with their counts, on one line that scrolls sideways under a fade; where they do not all fit, a button at its end lists every group; then your `tools` and the view switch (three radios: Large, Dense, A list)', note: 'With no groups and no tools the switch stands in the search’s row; a popover has none' },
    { part: 'Filters', measure: 'A row for each of the open kind’s filters under the bar: its name at 11 px in ink 3, then its options as chips' },
    { part: 'Controls', measure: 'The open kind’s `controls` on one line over the grid, as many as fit; a button at its end opens the others' },
    { part: 'Grid', measure: 'Cards at least 248 px, as many as fit and never more than six a row; dense: at least 184 and eight; a list: rows of at least 420, two columns; 12 px apart (dense 8)' },
    { part: 'Tile', measure: 'Padding 4, radius 12, the ink at 3.5% with an even inner ring at 4.5%; the picture 16:10, flat; under it at least 42 px: the name at 12 px weight 550, one line, and one line of about at 11 px in ink 3 (no about in a dense grid)', note: 'The facts and the hover actions (bookmark, Add) share one cell at the line’s end, so the line never changes width' },
    { part: 'Groups', measure: 'A head per group: its name at 12 px weight 600, its count, one line of about at 11 px; 16 px over a head' },
    { part: 'Details', measure: 'In place of the grid: Back, where the item is from and its bookmark; the item large (16:9, radius 10) from renderDetails or renderPicture, its name, its text and facts, then `renderMore`', note: 'What can be done with it stands at the end of the foot: More like it, your `actions`, and Add with ↵' },
    { part: 'Foot', measure: 'At least 40 px: your `foot` at the start, the keys at the end (↵ Add, Space Details, Esc Close) in the window form at a desk', note: 'As tall in the popover and in a sheet' },
    { part: 'Popover', measure: 'form="popover": 320 px beside `anchor`: the title when given, the search, the kinds as chips, cards two a row, your `foot`' },
    { part: 'Touch', measure: 'A Sheet, full or half: the kinds as a sideways row of chips, cards two a row (a list one), a tap shows the details, Add there; Done at the end of its head' },
  ],
  api: `import type { JSX, ReactElement, ReactNode, RefObject } from 'react';
// IconComponent: see Icons.
// Anchor, MenuEntry, MenuItem: see Menu.
// Commit: see useValue.
// PictureState: see Card.

/** The browser over the whole window, or a popover for picking one thing. */
export function LibraryBrowser<T extends LibraryItem>(props: LibraryBrowserProps<T>): JSX.Element;

export type LibraryKind = {
  id: string;
  label: string;
  icon?: IconComponent | ReactElement;
  count?: number;
  /** One of the seven kind hues, for its icon tile when open. */
  hue?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  about?: string;
  /** Its groups, as chips in one line under the search, one of them chosen (\`group\`, \`onGroup\`). An "All" is a group of
   *  yours like any other. The items of the group chosen are yours to give. */
  groups?: readonly LibraryKindGroup[];
  /** What cuts any of its groups another way, a row each under the groups (\`filterBy\`, \`onFilterBy\`): the items that pass
   *  are yours to give. Drawn in the window and in a finger's sheet; in the popover they are yours to draw, in \`foot\`. */
  filters?: readonly LibraryFilter[];
  /** Its things are heard before they are added: a press on one plays it, and a second stops it (\`onPlay\`, \`playing\`). Each
   *  has an Add of its own at the end of its name, in every view and under a finger. */
  plays?: boolean;
};

export type LibraryItem = {
  id: string;
  kind: string;
  name: string;
  /** One line under its name in the grid; the search reads it too. */
  about?: string;
  /** All that is said of it, in its details; left out, \`about\` is said there. */
  text?: string;
  group?: string;
  facts?: string;
  isNew?: boolean;
  /** Its press opens something (a kind, a chooser) and adds nothing: its words say Open, and nothing is shown or said
   *  as added. */
  opens?: boolean;
  /** Still coming, or not to be added yet: true, or why in words. Drawn as loading, and not pressed. */
  coming?: boolean | string;
  /** A person's own, brought or made by them: it can be given another name (\`onRename\`) and deleted (\`onDelete\`). */
  own?: boolean;
};

export type LibraryView = 'large' | 'dense' | 'list';

export type LibraryBrowserProps<T extends LibraryItem> = {
  open: boolean;
  /** To be closed, and \`how\` that was asked. (It closes nothing by itself as a thing is added: that is yours, in \`onAdd\`.)
   *
   * @example
   * // Esc goes back to what was looked through before; its button and a press outside close it.
   * onOpenChange={(open, how) => (how === 'escape' && before ? setKind(before) : setOpen(open))} */
  onOpenChange(open: boolean, how?: Closed): void;
  kinds: readonly LibraryKind[];
  /** The kind that is open. While the browser is open, where its grid was left is kept by kind, group, filters and words
   *  together: two sets of things shown under one kind need a \`group\` of their own, or a kind. */
  kind: string;
  onKind(kind: string): void;
  /** The items of the kind open (of its group chosen, that pass its filters), or every kind's while a query is typed (see
   *  \`searchIn\`). */
  items: readonly T[];
  /** Groups of what is shown, each a head over its items, in order; an item's group names one. */
  groups?: readonly LibraryGroup[];
  /** Which of the open kind's groups (its \`groups\`, the chips under the search) is chosen. Left out, the browser keeps
   *  it, for each kind and while it is closed too: the first one to begin with, or that of \`current\`. */
  group?: string | null;
  /** Another of the open kind's groups was chosen: give the items of it. */
  onGroup?(group: string): void;
  /**
   * Where the search looks. \`'all'\` (the default): in every kind. While a query is typed the chips are away, \`items\` are
   * every kind's, and what is found is headed by its kind. \`'kind'\`: in the open kind alone. The chips stand and may be
   * pressed with the query typed, \`items\` are what the chosen one holds, as with no query, and what is found is headed
   * by your \`groups\`. Where nothing is found there, \`empty\` is the place to offer the search of every kind:
   *
   * @example
   * const [searchIn, setSearchIn] = useState<'all' | 'kind'>('kind');
   * const [query, setQuery] = useState('');
   * const everywhere = searchIn === 'all' && query.trim() !== '';
   * <LibraryBrowser {...rest} searchIn={searchIn} query={query}
   *   onQuery={(typed) => { setQuery(typed); if (!typed) setSearchIn('kind'); }}
   *   onKind={(kind) => { setKind(kind); setSearchIn('kind'); }}
   *   items={everywhere ? everyThing : thingsOf(kind, group)}
   *   empty={(typed) => searchIn === 'kind'
   *     ? <Button onClick={() => setSearchIn('all')}>Search every kind for “{typed}”</Button>
   *     : null} />
   */
  searchIn?: 'all' | 'kind';
  /** How what a search of every kind finds is ordered: the kinds that come first, by their ids, then the others as on the
   *  rail. (Three motions, before a thousand icons of the same word.) */
  searchOrder?: readonly string[];
  /** What is chosen in the open kind's filters (its \`filters\`, a row each under the groups), each by its id: a filter not
   *  named stands at its first option. Left out, the browser keeps it, for each kind and while it is closed too. */
  filterBy?: Readonly<Record<string, string>>;
  /** Another option of a filter was chosen: give the items that pass it, of whatever group is chosen. */
  onFilterBy?(filter: string, option: string): void;
  /** At the end of the line of chips: a control of your own (a sort). */
  tools?: ReactNode;
  /**
   * The open kind's own controls, on a line over the grid: how its things are played, or what one is made with, before it is
   * added. Give those of \`kind\`, or none; a search of every kind has none of them either. As many as the line has room for
   * stand on it, in their order, and a button at its end opens the others. What is typed in one is kept by a press on a
   * tile, before the thing is added. (Give the same object while nothing in it changes: it is then not drawn again as the
   * grid scrolls.)
   *
   * @example
   * const [style, setStyle] = useState<string | null>('words'); // (a Select may have nothing chosen)
   * const [strength, setStrength] = useState('Default');
   * <LibraryBrowser {...rest}
   *   controls={kind !== 'motion' ? undefined : { label: 'How it plays', items: [
   *     { id: 'style', label: 'Style', control: <Select label="Style" options={STYLES} value={style} onCommit={(c) => setStyle(c.value)} /> },
   *     { id: 'strength', label: 'How strong', control: <Segmented label="How strong" options={['Subtle', 'Default', 'Bold']} value={strength} onCommit={(c) => setStrength(c.value)} /> },
   *   ] }} />
   */
  controls?: LibraryControls | undefined;
  /**
   * The thing that is on now: a ring on its tile, and the browser opens at it, its row in view and in hand for the
   * arrows. Its id; or its place, for a thing that is not among the items of the kind or the group open: as the browser
   * opens it asks for that kind (\`onKind\`) and that group (\`onGroup\`).
   */
  current?: string | LibraryPlace | null;
  query?: string;
  defaultQuery?: string;
  onQuery?(query: string): void;
  /** Default: the name and about contain every word typed, case and accents aside. A consumer with its own index passes () => true and filtered items. */
  filter?(item: T, query: string): boolean;
  /** ↵ in the search takes the first of what is found, as it does on that thing's tile (⇧ ↵ adds it and stays), and that tile is
   *  marked while something is typed. At a desk; under a finger ↵ is the screen keyboard's own. Default false. */
  enterTakesFirst?: boolean;
  view?: LibraryView;
  defaultView?: LibraryView;
  onView?(view: LibraryView): void;
  /** How many tiles stand in a row of the open view: told as it opens, and each time that is another. */
  onColumns?(count: number): void;
  renderPicture(item: T, state: LibraryPictureState): ReactNode;
  /** The picture of the details, where it is not \`renderPicture\`'s: a \`BeforeAfter\`, the look that is chosen. */
  renderDetails?(item: T, state: LibraryPictureState): ReactNode;
  /**
   * More of a thing in its details, under its words: its looks to press, what it is made of, what can be changed.
   *
   * @example
   * <LibraryBrowser {...rest}
   *   renderDetails={(item) => <Look of={item} look={looks[item.id]} />}
   *   renderMore={(item) => <Tiles label="Looks" items={looksOf(item)} value={looks[item.id]} onCommit={({ value }) => choose(item.id, value)} />}
   *   actions={(item) => [{ id: 'put', label: 'Put on “Headline”', keys: 'P', onSelect: () => putOn(item, looks[item.id]) }]} />
   */
  renderMore?(item: T, state: LibraryMoreState): ReactNode;
  /** What else can be done with a thing, as buttons beside Add in its details: lines of a menu, each with its key there,
   *  and off with its reason. (The same lines may stand in its \`menu\`.) */
  actions?(item: T): readonly MenuItem[];
  /** While one thing is large, the groups, your tools and the filters are away: what is under them belongs to the grid. So is
   *  the switch of view where it stands at the end of their line (at a desk, where there are groups or tools); in the search's
   *  line it stays. Default false: a press on one of them goes back to the grid. */
  detailsAlone?: boolean;
  /**
   * A press or ↵: add it. ⇧ ↵ asks to add and stay (\`keepOpen\`): the browser closes nothing itself either way, you do. It
   * is shown and said as you answer, and not before: with nothing, or with \`{ say: 'Glow put on 3 layers' }\` in your own words (an empty \`say\` where you say it elsewhere; a thing
   * that only \`opens\` has no others). With \`false\` nothing was added, and with \`{ whyNot: 'The layer is locked' }\` why not is
   * said where it was asked. Where you know later, answer with a promise of one of these: until it comes the tile is as it
   * was. (One that fails has added nothing, and is yours to hear of.)
   *
   * @example
   * onAdd={async (item) => {
   *   const put = await layers.putOn(item);
   *   return put.done ? { say: \`\${item.name} put on \${put.count} layers\` } : { whyNot: put.reason };
   * }}
   */
  onAdd(item: T, keepOpen: boolean): LibraryAnswer | void | PromiseLike<LibraryAnswer | void>;
  /**
   * Why a thing cannot be added now, in words ("Choose a layer first"); nothing when it can. Asked of the tiles that are
   * drawn, each time they are, and again at the press, so it follows what is chosen in the application while the browser is
   * open. Such a thing is drawn, looked at, played and found as any other. Its Add is off, and says why: at a press on its
   * tile over the picture, in its details beside Add, in its menu, and in the foot where the keys are.
   */
  whyNot?(item: T): string | null | undefined;
  /** What a finger's tap on a thing's picture does: opens its details, where its Add is (default), or adds it at once, as a press at
   *  a desk does. Its details are then under a tap on its name, and in the menu that a hold opens. */
  tap?: 'details' | 'add';
  /** The thing that is heard now, by its id, of a kind whose things are heard (its \`plays\`); null for none. */
  playing?: string | null;
  /**
   * A press on a thing that is heard, or the space bar: play it, and nothing else; or stop, with null. The browser makes no
   * sound itself. A press on one you have not said is heard yet asks for quiet as well. It asks for quiet too as it closes, as another kind, group, filter or search is shown, as the thing heard
   * is gone, and as one is added, where something is heard or was asked for. Left out, a kind's \`plays\` says nothing.
   */
  onPlay?(item: T | null): void;
  /** ⌘ ↵: ask for more like it, where the consumer can. */
  onLike?(item: T): void;
  bookmarks?: ReadonlySet<string>;
  onBookmark?(id: string, on: boolean): void;
  /** One of a person's own things (its \`own\`) is given another name, typed in the place of the old one: F2, its menu's
   *  Rename, a press on its name in the details. ↵, leaving the field or a press elsewhere keeps it, trimmed: one commit. Esc,
   *  or an empty name, puts the old one back. (Of a thing that goes while its name is typed you are told it all the same, for an
   *  id you may no longer have.) */
  onRename?(id: string, commit: Commit<string>): void;
  /**
   * One of a person's own things is to be deleted: ⌘ ⌫, or the last line of its menu. Answer \`false\` where it is kept, or
   * asked about first: it may then be asked for again at once (else not for 400 ms: an application may be slow). Whenever
   * it goes, the keyboard goes to the one in its place, from a question in the foot and from a dialog too.
   *
   * @example
   * const [asked, setAsked] = useState<Film | null>(null);
   * const question = useRef<HTMLDivElement | null>(null);
   * useOverlay(asked !== null, question, { onClose: () => setAsked(null) }); // Esc, or a press elsewhere, keeps it
   * // Its \`key\` tells it from the foot it stands in the place of: its button is drawn anew, and takes the keyboard.
   * <LibraryBrowser {...rest}
   *   onDelete={(film) => { setAsked(film); return false; }}
   *   foot={asked
   *     ? <div key="asked" ref={question}>Delete “{asked.name}”? <Button autoFocus onClick={() => { remove(asked); setAsked(null); }}>Delete</Button></div>
   *     : <WhereItGoes key="goes" />} />
   */
  onDelete?(item: T): void;
  menu?(item: T): readonly MenuEntry[] | false;
  /** The foot's start: where an added thing goes, or controls of your own. In every form. */
  foot?: ReactNode;
  /** What nothing found shows, under its words: a way to make it, or to look elsewhere (see \`searchIn\`). (Where nothing is
   *  there with nothing typed, the browser says so itself, and lets go of the group and the filters that leave nothing.) */
  empty?(query: string): ReactNode;
  /** What a kind that holds nothing at all shows under its words, while nothing is typed: a way to make the first one. */
  emptyKind?(kind: string): ReactNode;
  /** More items are coming: their places are drawn, and nothing is said to be missing. */
  loading?: boolean;
  /** Live pictures at once. Default 3. */
  liveMost?: number;
  label?: string;
  /** The popover's head: this title and a close button. Under a finger, the sheet's title. */
  title?: ReactNode;
  placeholder?: string;
  /** The whole window (default), or a popover beside \`anchor\` for picking one thing. Under a finger the window is a sheet on
   *  a phone, and a window from 640 px of width (and 500 of height) up. */
  form?: 'window' | 'popover';
  /** Where the popover form stands. */
  anchor?: Anchor;
  /** What has the keyboard as it opens: the search (default at a desk), or the grid, where the arrows walk at once and nothing is
   *  typed (default under a finger, whose screen keyboard would come up over what it opens at). */
  opensOn?: 'search' | 'grid';
  /** A phone's sheet that is lower than this at its full height (a phone turned) keeps only the search over its grid. Default
   *  480 px, as for a tablet's window over its keyboard. */
  lowUnder?: number;
};

/** What came of an Add (see \`onAdd\`): nothing to say, \`false\` where nothing was added, or in your words what was done or why not. */
export type LibraryAnswer = false | {
  say?: string | undefined;
  whyNot?: string | null | undefined;
} | null | undefined;

/** What the application's own part of the details is told: \`live\`, one picture of it may play now, beside the large one
 *  (each of more asks for itself, with \`useLive\`); \`touch\`, it is under a finger. */
export type LibraryMoreState = {
  live: boolean;
  touch: boolean;
};

/** What a picture is told: \`live\`, it may play now; \`near\`, it is worth drawing; \`large\`, it is the one of the details; and
 *  \`playing\`, its thing is heard now. */
export type LibraryPictureState = PictureState & {
  large: boolean;
  playing: boolean;
};

export type LibraryControl = {
  id: string;
  /** Its name ("How strong"), written beside it where that button opens it. */
  label: string;
  /** A part with a value that you keep: a \`Select\`, a \`Segmented\`, a \`Value\`. */
  control: ReactNode;
};

/** A kind's own controls: how its things are played, or what one is made with, before it is added. */
export type LibraryControls = {
  /** What they are together: said to a reader, and written on the button that opens those the line has no room for ("How
   *  it plays"). */
  label: string;
  /** Up to five, the one that is asked most first. */
  items: readonly LibraryControl[];
};

/** One row of filters: its name, "Made of", then its options, one of them chosen, the first to begin with (an "Anything"
 *  is an option of yours like any other). */
export type LibraryFilter = {
  id: string;
  label: string;
  options: readonly LibraryKindGroup[];
};

/** A group of what is shown: its head over its items. */
export type LibraryGroup = {
  id: string;
  label: string;
  /** The heading it stands under, in words: written once, over the first of those that share it and hold anything. Give
   *  them one after another. */
  under?: string;
  about?: string;
  /** Drawn so whatever the view: \`dense\` cards, or \`compact\` ones (a small picture over its name: a row of starts). */
  view?: 'dense' | 'compact';
};

/** One of a kind's groups, or one option of a filter: a chip of the lines under the search. */
export type LibraryKindGroup = {
  id: string;
  label: string;
  /** The heading it stands under, in words ("Labels"): written before the first of those that share it, in the line of
   *  chips and in the list of every one. Give them one after another. */
  under?: string;
  /** How many things it holds. */
  count?: number;
  icon?: IconComponent | ReactElement;
};

/** Where a thing stands: its id, and the kind and the group whose chips are to be chosen to see it. */
export type LibraryPlace = {
  id: string;
  kind?: string;
  group?: string;
};

/** Puts an overlay of the application's own on the library's stack of floating parts while \`open\` is true. */
export function useOverlay(open: boolean, surface: RefObject<HTMLElement | null>, options: OverlayOptions): void;

export type OverlayOptions = {
  /** Esc reached it, or a press landed outside it and its opener. Close it here, at once or a moment later: that press is
   *  the one that closes it, and does nothing more in a \`LibraryBrowser\` under it. If it is to stay open, say \`stays\`. */
  onClose(how: 'escape' | 'outside'): void;
  /** What opened it: a press there is not outside it, its scope is taken on, and the focus goes back to it (left out, to
   *  what had it as it opened). */
  opener?: RefObject<Element | null>;
  /** Makes the rest of the page inert while it is open, what opened it too. Default false. */
  modal?: boolean;
  /** A press outside leaves it open (a palette beside what it works on): \`onClose\` is not told of it, and it is a press as
   *  any other where it lands. Default false. */
  stays?: boolean;
};

// Not exported: what the types above are made of.

/** How the browser is to be closed: by Esc, or a phone's Back; by its button, or as its sheet is put away under a finger; the
 *  window form also by a press on the page beside it. */
type Closed = 'escape' | 'button' | 'outside';`,
  contract: [
    'Everything shown is the consumer’s: kinds, items, groups, pictures, details and the foot; the browser lays them out, filters by name and about unless given a `filter`, and handles keys, focus and the live budget.',
    'Open is the whole window over the page, a modal layer: focus moves to the search and is held; the page under it is inert; Esc closes the details, then clears the search, then asks to close the browser (onOpenChange(false, "escape")), one at a time; closing returns focus to what opened it.',
    'A press on a tile or ↵ adds it (onAdd(item, false)); ⇧ ↵ calls onAdd(item, true). The browser closes nothing itself as a thing is added: close it in onAdd unless keepOpen is true. onAdd may answer false (nothing was added), your own words to say, or why not, at once or as a promise.',
    'Space or a press on the tile’s name opens its details in place of the grid, and Esc returns to the same place in the grid, scrolled where it was.',
    'Of a kind with `plays`, a press or Space on a tile plays it or stops it (onPlay) and ⇧ Space opens its details; such a tile has an Add of its own, always drawn.',
    'Pictures: renderPicture is called with { live, near, large, playing }. At most liveMost (3) are live at once: the tile under the pointer or with focus first, then those last come to, and the details’ picture. In a grid of more than 40 rows only the rows within 240 px of the view are drawn.',
    'Search filters as the person types, in memory, never waiting for a picture. With searchIn "all" (the default) `items` are every kind’s while a query is typed, and what is found is headed by its kind; with "kind" the search stays in the open kind. Names that begin with what was typed come first.',
    'Keys 1 to 9 go to the first nine kinds, except while typing in a field; the arrows walk the tiles by rows of the grid as it is laid out.',
    'Cards are at least 248 px wide (184 dense); a name longer than its card is cut with an ellipsis and whole in its tooltip.',
    'No shadow under a picture; the sheet, which floats, has one.',
    'Under the touch scope it is a full Sheet on a phone, and the window from 640 px of width and 500 of height up: which of them is settled as it opens, and kept until it closes. A tap on a tile shows its details, and Add is pressed there; with tap "add" it adds at once, and the details are under a tap on the name.',
    'As it opens the keyboard is in the search, and under a finger on the sheet’s title or the grid, so that no screen keyboard comes up; `opensOn` says otherwise.',
    'With `enterTakesFirst`, ↵ in the search adds the first thing found and ⇧ ↵ adds it and keeps the browser open, both at a desk alone; that tile has a ring in the ink while the search has the keyboard. A held ↵ adds once.',
    'onColumns tells how many tiles stand in a row of the open view, as it opens and each time that is another.',
    'Never: fetches, adds or stores anything; holds a catalogue; plays more than liveMost pictures.',
  ],
  states: [
    { state: 'rest', shows: 'The rail with the open kind on the chosen fill, the search, the bar, the grid of tiles with stills.' },
    { state: 'hover', shows: 'A tile one step lighter (the ink at 7%) and its picture live; the bookmark and Add in place of the facts.' },
    { state: 'pressed', shows: 'A tile gives to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring 2 px outside the tile’s picture, inside the tile’s box; its picture live as on hover.' },
    { state: 'loading', shows: 'Skeleton tiles of the grid’s size while items come; the rail and the search work at once.' },
    { state: 'empty', shows: 'Nothing found: a 32 px search icon, “Nothing is called “…”.” (“Nothing here is called “…”.” with searchIn "kind"), and your `empty`. With nothing typed: “Nothing here.”, or “Nothing here with “Soft” chosen.” and Show all, which lets go of the group and the filters. Under “Nothing here.” stands your `emptyKind`.' },
    { state: 'added', shows: 'The tile’s picture darkens and a 24 px tick stands in its middle for 1 s. The browser stays open until you close it.' },
    { state: 'on now', shows: 'The thing named by `current`: an even 1.5 px accent ring inside its tile’s edge; the browser opens at it.' },
    { state: 'coming', shows: 'An item with `coming`: its picture a well, its name in ink 3; it cannot be pressed.' },
    { state: 'not now', shows: 'An item `whyNot` gives a reason for: drawn as any other, its Add off; pressed, the reason stands over its picture for 4 s. The foot and the details say it too.' },
    { state: 'heard', shows: 'The thing named by `playing`: its Listen button in the accent, with Stop.' },
  ],
  keys: [
    { keys: 'Type', does: 'Search: the field has the keyboard as the browser opens, unless `opensOn` is "grid".' },
    { keys: '← → ↑ ↓', does: 'Walk the tiles by rows; ↓ from the search into the grid. With focus on the rail, ↑ ↓ open the kind before or after.' },
    { keys: 'Home', does: 'The first tile; on the rail, the first kind.' },
    { keys: 'End', does: 'The last tile; on the rail, the last kind.' },
    { keys: '↵', does: 'Add the tile in focus, or the item whose details are open; in the search, with `enterTakesFirst`, the first thing found.' },
    { keys: '⇧ ↵', does: 'Add it with keepOpen true.' },
    { keys: 'Space', does: 'Its details; again, back to the grid. On a thing that is heard: play it, or stop.' },
    { keys: '⇧ Space', does: 'The details of a thing that is heard.' },
    { keys: '⌘ ↵', does: 'More like it, where you give onLike.' },
    { keys: 'B', does: 'Bookmark the tile in focus, where you give onBookmark.' },
    { keys: 'F2', does: 'Rename the tile in focus, when it is the person’s own and you give onRename; in the field ↵ keeps the name and Esc puts the old one back.' },
    { keys: '⌘ ⌫', does: 'Delete the tile in focus, when it is the person’s own and you give onDelete.' },
    { keys: '⌘ 1', does: 'Large cards.' },
    { keys: '⌘ 2', does: 'Dense cards.' },
    { keys: '⌘ 3', does: 'A list.' },
    { keys: '1 … 9', does: 'The first nine kinds on the rail, except while typing.' },
    { keys: '⌘ F', does: 'Into the search.' },
    { keys: 'Esc', does: 'Close the details, then clear the search, then close the browser.' },
    { keys: '⇧ F10', does: 'The tile’s menu.' },
  ],
  pointer: [
    'Press a tile: add it, or play it where its kind plays. Press its name: its details. Rest: live, with the bookmark and Add.',
    'Press a kind on the rail, a chip or the view switch: what they say.',
    'Press outside the sheet (on the dimmed page): onOpenChange(false, "outside").',
    'Wheel scrolls the grid; a sideways swipe over the chips scrolls them.',
    'Right click on a tile: its menu (Listen where it plays, Add, Add and keep open, Details, Bookmark, Rename, then `menu`, and Delete last), never the browser’s.',
  ],
  touch: [
    'On a phone a Sheet that opens full, on its title and not in the search, so the keyboard stays down: the kinds as a sideways row of 44 px chips over the search, cards two a row, a tap shows the details with the item large, Add (44 px) there.',
    'Done at the end of its head closes it (onOpenChange(false, "button")), and so do a pull down, a press on the dimmed page and the system’s Back.',
    'On a tablet (640 px and wider, 500 and higher) the window, clear of the screen’s edges and of its keyboard: the rail’s rows 44 px, a narrow rail 84 px with each kind’s name under its icon, as many cards in a row as the room holds. Its Close, a tap on the dimmed page and the system’s Back close it; Back closes the details first.',
    'With tap="add" a tap adds at once; the details are under a tap on the name and in the menu.',
    'In a sheet lower than 480 px (a phone turned; `lowUnder`), and in a tablet’s window that its keyboard leaves lower than that, the title with Done, the kinds and the chips scroll away with the grid; the search stays.',
    'Live: only the details’ picture (no hover); the grid is stills.',
    'A long press on a card opens its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'A modal dialog (the APG Dialog pattern) named by `label`, holding a navigation of the kinds (aria-current on the open one; chips in a popover and on a phone), a search field, and the grid as a grid (the APG Grid pattern: one tab stop, arrows by rows).',
    name: '`label`, default “Library”; the search “Search shapes” by the open kind; each tile its name and kind, about as its description.',
    says: 'A search says its count politely (“10 found”; “10 found, Glow first” where ↵ takes the first) once typing rests for 500 ms; an add says “Glow added”, or the words onAdd answers with.',
    notes: [
      'Focus held inside while open, returned to the opener on close.',
      'The details are a region named by the item; Esc returns focus to its tile.',
      'Reduced motion: opens and closes at once; nothing plays live.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-shadow-float',
    '--pu-radius-2xl',
    '--pu-radius-asset',
    '--pu-radius-control',
    '--pu-radius-lg',
    '--pu-scrim',
    '--pu-well',
    '--pu-well-hover',
    '--pu-fill-3',
    '--pu-fill-chosen',
    '--pu-line',
    '--pu-hairline',
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-kind-*',
    '--pu-kind-tint',
    '--pu-control-md',
    '--pu-control-lg',
    '--pu-control-sm',
    '--pu-type',
    '--pu-type-sm',
    '--pu-type-title',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-ease-out',
    '--pu-z-modal',
    '--pu-focus-ring',
    '--pu-card-near',
    '--pu-librarybrowser-inset',
    '--pu-librarybrowser-dim',
    '--pu-librarybrowser-blur',
    '--pu-librarybrowser-radius',
    '--pu-librarybrowser-rail',
    '--pu-librarybrowser-card',
    '--pu-librarybrowser-card-dense',
    '--pu-librarybrowser-row',
    '--pu-librarybrowser-most',
    '--pu-librarybrowser-most-dense',
    '--pu-librarybrowser-foot',
    '--pu-librarybrowser-rail-narrow',
    '--pu-librarybrowser-card-compact',
    '--pu-librarybrowser-most-compact',
    '--pu-librarybrowser-control',
    '--pu-librarybrowser-gap',
    '--pu-librarybrowser-pad',
    '--pu-librarybrowser-every',
    '--pu-librarybrowser-cols',
    '--pu-librarybrowser-hear',
  ],
  doDont: [
    { do: 'Give the browser the whole window, with clear labels.', dont: 'Squeeze it beside a panel where names are cut.' },
    { do: 'Let details carry the large live look.', dont: 'Play every tile of the grid.' },
    { do: 'Close it in onAdd unless keepOpen is true.', dont: 'Leave it open after every add: the person adds one thing most often.' },
  ],
  size: 64159,
};
