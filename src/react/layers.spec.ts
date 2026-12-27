import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Layers',
  family: 'structure',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Layers',
    'LayerKind',
    'LayerTag',
    'LayerMarks',
    'LayerNode',
    'LayerPlace',
    'LayersMessages',
    'LayersProps',
    'LayerFlag',
    'LAYERS_MESSAGES',
  ],
  purpose: 'The tree of what a picture is made of: groups that open and fold, rows drawn only where they are seen once there are more than 40, rename in place, hide and lock, drag to reorder, find by name, and the path of the selection. The kinds of thing are the consumer’s (a map of kind to name, icon and hue), so a design tool can have kinds a motion tool has not.',
  anatomy: [
    { part: 'Tree', measure: 'Put in a panel’s body without its inset (flush): rows full width, so their lines run straight from edge to edge' },
    { part: 'Row', measure: 'LayerRow: 28 px (comfortable 32, touch 52), straight (radius 0), a hairline along its top between every two rows, chosen rows included; the line’s colour is --pu-layers-row-line' },
    { part: 'Find', measure: '⌘ F: a 24 px field across the tree’s top, over the rows, with “3 found” at its end once something is looked for; kind chips under it (24 px, one per kind present, its hue at 70%; pressed, its hue at 18% with an even hairline ring of it); Select all found' },
    { part: 'Drop line', measure: 'While dragging: a straight 2 px accent line with square ends at the row boundary, starting at the target depth’s indent, with a 6 px true circle at its start; “into” a group: the group row at the accent soft fill with an even 1.5 px accent ring inside its straight edges' },
    { part: 'Sticky head', measure: 'In a long list (past foldPast rows): the group the first row in view belongs to, drawn at the tree’s top over the rows, with a hairline under it; a press scrolls to the group' },
    { part: 'Path', measure: 'In the foot (once past foldPast layers, or with path): the chosen layer after the groups it stands in, as 22 px buttons in 11 px, the last in ink 1; past three, “…” and the last two; several chosen: “3 chosen · all text”; none: “Nothing chosen”; then two icon buttons, Open to the selection and Fold every group (Open every group when none is open)' },
    { part: 'Choosing', measure: 'While several are chosen by a press each (draft): a round 18 px mark in the eye’s place in every row, a ring in ink 3, filled with the accent and a tick once the row is chosen; and in the foot’s place, over a hairline, a bar with how many are chosen, your controls (renderChoosing) and Done' },
  ],
  api: `import type { JSX, ReactElement, ReactNode, Ref } from 'react';
// IconComponent: see Icons.
// KindHue: see Timeline.
// Commit: see useValue.
// LayerRowProps: see LayerRow.

export function Layers(props: LayersProps): JSX.Element;

/** A kind of thing, the consumer's: "Text" with its icon and one of the seven hues. */
export type LayerKind = {
  name: string;
  icon: IconComponent | ReactElement;
  hue: KindHue;
};

/** A mark of the consumer's at a row's end: an icon and a count in a hue ("2" effects). */
export type LayerTag = {
  label: string;
  icon?: IconComponent | ReactElement;
  count?: number;
  hue?: KindHue;
};

export type LayerMarks = {
  /** Keys in time: the key diamond. */
  keyed?: boolean;
  /** Moves without keys (an entrance, a loop): a small ring. */
  moves?: boolean;
  /** Loading: a share from 0 to 1, or waiting. */
  loading?: number | 'waiting';
  /** It could not be drawn: the reason. */
  failed?: string;
  /** Not seen at the playhead: the name in italics and ink 3. */
  away?: boolean;
  tags?: readonly LayerTag[];
};

export type LayerNode = {
  id: string;
  /** A key of kinds. */
  kind: string;
  /** Its own icon, in the place of its kind's: a star for a shape that is a star. */
  icon?: IconComponent | ReactElement;
  name: string;
  children?: readonly LayerNode[];
  hidden?: boolean;
  locked?: boolean;
  marks?: LayerMarks;
};

/** Where a layer stands: its group (null at the top) and its place among the group's children. */
export type LayerPlace = {
  id: string;
  parent: string | null;
  index: number;
};

export type LayersMessages = {
  /** The tree's name, when it is given no label. */
  layers: string;
  /** The find field's name and the find button. */
  find: string;
  found: (count: number) => string;
  noneFound: (query: string) => string;
  selectFound: string;
  rename: string;
  move: string;
  hide: string;
  show: string;
  lock: string;
  unlock: string;
  solo: string;
  nothingSelected: string;
  /** Several chosen: "3 chosen · all text". \`kinds\` is allKind(…) or kindsCount(…). */
  selectedCount: (count: number, kinds: string) => string;
  openToSelection: string;
  foldAll: string;
  openAll: string;
  /** A row's kind as a reader hears it after the name: "Title, text layer". */
  kindLayer: (kind: string) => string;
  /** Said after a move: "Title moved to Group 2, 3 of 5". */
  movedTo: (name: string, group: string, place: number, of: number) => string;
  /** Said when the keys walk a layer into a group, or out of one: "Title moved into Group 2, 1 of 4". The place is its
   *  new one, among the layers it now stands with. */
  movedInto: (name: string, group: string, place: number, of: number) => string;
  movedOutOf: (name: string, group: string, place: number, of: number) => string;
  couldNotDraw: (reason: string) => string;
  /** LayersRail's words. */
  rail: string;
  openLayers: string;
  groupOf: (count: number) => string;
  hideNamed: (name: string) => string;
  lockNamed: (name: string) => string;
  /** The marks as a reader hears them, in the row's description. */
  marks: Readonly<Record<'keyed' | 'moves' | 'loading' | 'hidden' | 'locked' | 'failed', string>>;
  /** In the row's description, for a layer that is not hidden (or locked) itself, in a group that is. */
  hiddenByGroup: string;
  lockedByGroup: string;
  addLayer: string;
  /** The eye and the lock of a hidden or locked layer: "Show Title", "Unlock Title". */
  showNamed: (name: string) => string;
  unlockNamed: (name: string) => string;
  /** A layer at the top of the tree, as movedTo names its group. */
  topLevel: string;
  /** "all text": every chosen layer of one kind. */
  allKind: (kind: string) => string;
  /** "2 kinds". */
  kindsCount: (count: number) => string;
  /** The path of the selection in the foot. */
  path: string;
  /** The find's kind chips. */
  kinds: string;
  /** The menu's line for the consumer's delete. */
  delete: string;
  /** A layer still loading, by its share; and one waiting in line. */
  loadingShare: (share: number) => string;
  waiting: string;
  /** Choosing several by a finger: the bar's name, said as it begins; its button; and what is said once it is over. */
  choosing: string;
  done: string;
  choosingOver: string;
  /** A name repeated among its neighbours: "#2". */
  ordinal: (place: number) => string;
};

export type LayersProps = {
  nodes: readonly LayerNode[];
  kinds: Readonly<Record<string, LayerKind>>;
  selected: readonly string[];
  onSelect(ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void;
  /** A press on the one row that is chosen already, of which \`onSelect\` says nothing: bring its layer into view again. Told
   *  once of a double press. */
  onReselect?(id: string): void;
  /**
   * Draft, and may still change. Whether several rows are being chosen, each by a press of its own: every row then shows
   * whether it is chosen, a press adds it or takes it away (onSelect with 'toggle'), and a bar at the foot says how many and
   * has Done. Left out, the tree keeps it (see \`holdChooses\`). Given, it is yours, so a button of your own begins it by
   * setting true. Done and Esc end it and leave what is chosen; so does taking the last one away.
   */
  choosing?: boolean;
  /** Draft, and may still change. Choosing began or ended, or asked to when \`choosing\` is given. */
  onChoosingChange?(choosing: boolean): void;
  /**
   * Draft, and may still change. A finger or a pen held still on a row begins choosing with that row, where it would have
   * opened the row's menu; while choosing goes on, a hold opens the menu, for all that are chosen. A hold that goes on to a
   * carry moves the row as before; one of several chosen carries them all. Default false.
   */
  holdChooses?: boolean;
  /** Draft, and may still change. What to do with the chosen rows, in the bar while choosing: icon buttons, one to three. */
  renderChoosing?(ids: readonly string[]): ReactNode;
  /** Open groups, by id. Past foldPast rows, the default is the way to the selection only. */
  open?: readonly string[];
  defaultOpen?: readonly string[];
  onOpenChange?(open: string[]): void;
  onRename?(id: string, commit: Commit<string>): void;
  /**
   * The row being renamed, by id, or null. Left out, the tree keeps it (F2, ↵, a double-click, the menu's Rename).
   * Given, it is yours, so a menu line, a key or a button of your own renames a row by setting its id: the row is
   * brought into view first (a find that leaves it out is closed, the groups round it opened, the list scrolled).
   * Another id, or null, while a name is being typed keeps what was typed, as leaving the field does, and so does the
   * tree being taken away; only Esc puts the name back. Needs onRename.
   */
  renaming?: string | null;
  /** A rename begun by the tree's own ways, or ended (null): told, or asked for when \`renaming\` is given. */
  onRenamingChange?(id: string | null): void;
  /**
   * What an emptied name is. 'cancel' (default): the name is put back, nothing is told. 'commit': a rename to nothing,
   * onRename(id, { value: '', from, … }), for layers that are named by themselves until a person names them: the row
   * then shows whatever name you give it next.
   */
  emptyName?: 'cancel' | 'commit';
  /**
   * A drop, or a press of ⌥ ↑ ↓: value, where the moved layers stand now; from, where they stood. A drop lands where its
   * line (or the ring round a group) last showed. The keys walk the tree as it is drawn: down from just above an open
   * group the rows become its first, down from a group's last place they leave it, and up the other way round; a folded
   * group is stepped over whole.
   */
  onMove?(commit: Commit<readonly LayerPlace[]>): void;
  /**
   * Hidden or shown: one commit for each act, however many layers it changes (the eye: its row; ⇧ ⌘ H or the menu:
   * every chosen row). \`value\` lists each layer with its state after, \`from\` with its own state before, in one order: a
   * list of one for one row. Every one is hidden unless every one is hidden already, then every one is shown.
   */
  onHide?(commit: Commit<readonly LayerFlag[]>): void;
  /** Locked or unlocked, as onHide: one commit for each act, a list of every layer it changes. */
  onLock?(commit: Commit<readonly LayerFlag[]>): void;
  /** Solo is a way of looking, not a change: not a commit. */
  solo?: string | null;
  onSolo?(id: string | null): void;
  /** ⌫ or ⌦ by itself on chosen rows: the consumer's delete. With ⌘, ⌃, ⌥ or ⇧ held it is the application's own key. */
  onDelete?(ids: readonly string[]): void;
  /** The row under the pointer or the keyboard: outline it on the picture. */
  onHover?(id: string | null): void;
  /** The words looked for: a name is kept when it holds them. */
  find?: string;
  onFind?(query: string): void;
  /**
   * Whether the find's field is open. Left out, the tree keeps it (⌘ F opens it, Esc clears and closes). Given, it is
   * yours, so a button of your own or a LayersRail's Find opens it by setting true: the field takes the keyboard as it
   * opens. Set to false, it closes with what it looked for cleared, and the keyboard goes back to the row if it was in
   * the find.
   */
  finding?: boolean;
  /** The find's field opened or closed, or asked to when \`finding\` is given. */
  onFindingChange?(finding: boolean): void;
  /** The path of the selection in the foot. Default: once past foldPast. */
  path?: boolean;
  /** Default 40. */
  foldPast?: number;
  nameCut?: 'middle' | 'end';
  /**
   * The rows' menu. Left out: the tree's own lines (rename, hide, lock, solo, delete, as you handle them), and inside a
   * context-menu provider the registry's \`extend\` lines for a layer after them. false: no lines of the tree's own; inside
   * a provider the registry's menu for a layer answers (each row writes data-menu="layer", and data-layer-kind for a
   * rule by kind).
   */
  menu?: false;
  /** Draw a row of your own (it must keep LayerRow's props and roles). */
  renderRow?(node: LayerNode, props: LayerRowProps): ReactNode;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** A layer's switch (hidden, locked) as one act left it, or found it: a commit of hide or lock carries a list of these. */
export type LayerFlag = {
  id: string;
  on: boolean;
};

export const LAYERS_MESSAGES: LayersMessages;`,
  contract: [
    'Controlled: nodes and selected come in, and open, find, finding and renaming where you give them (left out, the tree keeps them); every change goes out (onSelect, onOpenChange, onRename, onMove, onHide, onLock, onDelete, onSolo). The tree never keeps a copy of the nodes: a host that ignores a move sees the rows go back.',
    'Choosing: a press chooses one (replace); ⇧ a range of the rows drawn, from the anchor (range); ⌘ toggles one (toggle); a press on the one chosen row changes nothing and goes out as onReselect(id), to bring its layer into view again; ↑ ↓ move the choice, ⇧ ↑ ↓ grow or shrink the range from the anchor one row at a time. Choosing is never a step of history. A right click chooses the row first unless it is already chosen, then opens its menu.',
    'Rename (with onRename): a double-click on a row (not its twist or an action), ↵ or F2: an input in the name’s place with the name selected; ↵ or leaving keeps it (trimmed), as onRename(id, { value, from, gesture: "type:n", label }); Esc puts it back, and so does an empty name unless emptyName is “commit”. Focus returns to the row, unless it was left for another control.',
    'Reorder (with onMove): a row (or the chosen rows, when the pressed row is chosen) drags after 3 px (usePointerDrag); before or after a row, or into a group when over its middle half; resting 600 ms over a folded group opens it; within 24 px of the tree’s top or foot it scrolls by up to 12 px a frame. The carried rows stay where they are, drawn lifted, and the drop line moves by style; React hears the start, each change of the group it would drop into, and the end. Released: one onMove({ value, from, gesture: "drag:n", label }) unless nothing moved; a drop into itself or its own children is refused (the line hides). Esc puts the rows back. ⌥ ↑ ↓ move the chosen rows one place, into an open group they meet and out of their own, one commit per press.',
    'Hide and lock: the eye and the lock at the row’s end, each one commit (onHide({ value, from, … }), value a list of { id, on }: each layer and its state after); ⌥ with the eye is solo (onSolo), a way of looking that is not a change; ⇧ ⌘ H and ⇧ ⌘ L hide and lock the chosen rows in one commit: all of them, unless every one is hidden (or locked) already.',
    'Long lists: past foldPast rows (40) the rows are virtual (useVirtualRows, six either side, the focused and dragged rows pinned) and the groups start folded except the way to the selection (in a shorter list they start open; open or defaultOpen says otherwise); the first chosen row is placed a third of the way down; a sticky head names the group of the first row in view.',
    'Find: ⌘ F opens the field; names that hold the words (any case) are kept with their groups, forced open, the words marked; kind chips keep one kind (⇧ adds); Esc clears and closes. A long list is only ever searchable this way (the browser’s find cannot reach rows not drawn).',
    'The rows have one tab stop (the focused row); a row’s actions are reached by its keys and its menu, never by ⇥. The find’s field and chips and the foot’s buttons are tab stops of their own.',
    'Choosing several, each by a press of its own (draft): it begins with a finger or a pen held on a row (holdChooses), or with a button of yours that sets `choosing`; what begins and ends it goes out as onChoosingChange. A press then adds a row or takes it away, and goes out as onSelect with toggle; a group’s twist still folds. Done, Esc or the last one taken away ends it, and Done and Esc leave what is chosen. With neither prop, nothing of it is there.',
    'A row is drawn again when it looks another way, so a press draws the row it chooses and the one that was chosen, and no other; nodes made anew with the same in them count as the same, and a node that you change must be a new object: one changed in place is drawn as it was. What renderRow draws is drawn with the tree.',
    'Never: a rounded row; a line along one edge of a row to say chosen; a React render per pointer move or scroll frame; a row that moves under the pointer when it is hovered (actions keep their space); a product’s kinds or words built in.',
  ],
  states: [
    { state: 'rest', shows: 'Straight rows with a hairline between every two, names in ink 2, the kind tiles in their hues.' },
    { state: 'hover', shows: 'The row under the pointer at the well’s fill, its name in ink 1, its actions shown in their kept space; onHover(id).' },
    { state: 'pressed', shows: 'The press fill on a row that is not chosen; nothing scales.' },
    { state: 'focus', shows: 'The focused row carries an even 1.5 px accent ring inside its straight edges (keyboard only).' },
    { state: 'dragging', shows: 'The carried rows lifted in their places (the raised ground, a shadow, 4 px toward the end side), the drop line or the “into” ring, the tree scrolling near its ends.' },
    { state: 'let go', shows: 'Every row in its new place at once, seen on its way there for 140 ms: the rows between close up, the carried ones pass over them on the raised ground. The next drag, a key that goes through the rows or another order ends it.' },
    { state: 'taken out, put in', shows: 'Every row in its place at once, seen on its way there for 200 ms. A row that is taken out, with all it holds, leaves a picture of itself that fades where it stood in 100 ms; one that is new, or back by an undo, comes in after that, in 140 ms. The next one goes on from where the rows are seen. At once, as ever: more than 24 rows at a time, another list, a fold and a find.' },
    { state: 'disabled', shows: 'A locked row: the lock shown at rest. Nothing in the tree is refused for it: it is chosen, renamed and moved as any other; what a lock stops on the picture is yours.' },
    { state: 'keyed', shows: 'A row whose layer has keys: the 12 px key diamond in the key colour at its end.' },
    { state: 'error', shows: 'A layer that could not be drawn: a 6 px danger dot at its end; the reason when the pointer rests on the dot, and in the row’s description.' },
    { state: 'loading', shows: 'A layer still loading: a 12 px whole ring filling by its share, or a whole-circle Spinner while waiting. Rows that have not come yet are not the tree’s to draw: Skeleton.Rows has a layer’s.' },
    { state: 'empty', shows: 'A find that keeps nothing: “No layer is called “rain””, in ink 3, in the rows’ place.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The row before or after, chosen.' },
    { keys: '⇧ ↑ ↓', does: 'Grow or shrink the range from the anchor (⇧ with Home, End, PgUp and PgDn too).' },
    { keys: '→', does: 'Open a group (⌥: every group inside it too); on an open one, its first row. In a right-to-left page → and ← change places.' },
    { keys: '←', does: 'Fold an open group; otherwise its group’s row.' },
    { keys: 'Home', does: 'The first row.' },
    { keys: 'End', does: 'The last row.' },
    { keys: 'PgUp PgDn', does: 'A page of rows up or down.' },
    { keys: '↵', does: 'Rename the row (onRename); when one other row is chosen, that one.' },
    { keys: 'F2', does: 'The same as ↵.' },
    { keys: 'Type', does: 'A name’s first letters: the next row whose name begins with them, chosen.' },
    { keys: '⌥ ↑ ↓', does: 'Move the chosen rows one place up or down (onMove): one commit a press.' },
    { keys: '⌫', does: 'Delete the chosen rows (onDelete; ⌦ too).' },
    { keys: '⇧ ⌘ H', does: 'Hide or show the chosen rows.' },
    { keys: '⇧ ⌘ L', does: 'Lock or unlock the chosen rows.' },
    { keys: '⌥ L', does: 'Fold every group; when none is open, open every one.' },
    { keys: '⌥ ⇧ L', does: 'Open to the selection: every other group folds and the selection scrolls into view.' },
    { keys: '⌘ F', does: 'Find a layer by name, with focus on a row.' },
    { keys: '⌘ A', does: 'Choose every row that is not folded away; while finding, every layer found.' },
    { keys: 'Esc', does: 'During a drag: put the rows back. Renaming: put the name back. In the find field: clear and close. On a row: one layer chosen in a group, the group; else nothing chosen. While several are being chosen: end it, and leave them chosen.' },
    { keys: '⇥', does: 'To the focused row and on: the find’s field and chips before the rows, the foot’s buttons after.' },
    { keys: 'Space', does: 'Press the focused button of the find or the foot. On a row the tree leaves it to the application (Play, say), but while several are being chosen: it adds the row or takes it away, and the arrows and a first letter move the focus alone.' },
    { keys: '⇧ F10', does: 'The chosen rows’ menu, or the focused row’s when it is not one of them (it is chosen first).' },
  ],
  pointer: [
    'Press a row: choose it; ⇧: a range; ⌘: in or out.',
    'Double-click a row: rename.',
    'Drag a row: reorder; over a group’s middle half: into it.',
    'Press the twist: open or fold; ⌥: every group inside.',
    'Press the eye: hide or show; ⌥: solo. Press the lock: lock or unlock.',
    'Right click a row: it is chosen first, unless it is one of the chosen, then its menu: Rename, Hide, Lock, Solo and Delete, each where you handle it, and inside a context-menu provider the registry’s lines for a layer after them. The browser’s menu never shows on a row.',
    'Over a row: onHover at once; what is under the pointer while rows come to their places, once all of them stand. Rest 350 ms on a name of more than 16 letters: the whole name in a tooltip; on the lock or the eye: what it does and its key.',
  ],
  touch: [
    'Rows 52 px, the twist a 44 px target, the eye always shown and the lock only when closed, as 44 px targets 8 px apart; locking is in the row’s menu.',
    'A tap chooses; a double tap on the name (within 350 ms) renames. A second single tap does nothing.',
    'A long press (450 ms) lifts the row: moved more than 8 px after it, it drags; released without moving, its menu opens as a sheet of lines. Without onMove the menu opens at the long press itself.',
    'Vertical travel before the long press scrolls the list. In a panel’s Sheet the tree is as tall as its rows and the sheet scrolls them, the find with them; opening the find brings its field into view.',
    'With `holdChooses` (draft), a row held and let go begins choosing with it, in place of its menu; each tap then adds a row or takes it away, a hold opens the menu for all that are chosen, and a hold on a chosen row that goes on to a drag carries them all. A hold on a row that is not chosen adds it first, so that what the menu does is done to all of them.',
    'With `holdChooses` a row’s menu takes two holds, one to begin and one to open it. Offer another way to its lines (in the bar by renderChoosing, or beside the tree), and a button that sets `choosing`: a hold is not found by looking.',
  ],
  a11y: {
    role: 'tree (the APG Tree View pattern, multiselectable) of treeitems with aria-level, aria-setsize, aria-posinset and aria-expanded, so a virtual list is counted whole.',
    name: '`label`, default messages.layers.layers.',
    says: 'Each row is named “Title, text layer”, with its marks as its description (“keyed, hidden”), its level, its place and its group’s size. After a drop a polite live region says “Title moved to Group 2, 3 of 5” (messages.layers.movedTo); after a move by keys into a group or out of one, “moved into” or “moved out of”; after a rename, the new name. The count of the find is a polite live region too.',
    notes: [
      'The focused row is pinned, so it is never removed from the page; arrows scroll it into view.',
      'A row’s actions are named (“Hide Title”, “Lock Title”) in their tooltips and hidden from readers: they are reached by keys (⇧ ⌘ H, ⇧ ⌘ L) and the menu, not by ⇥.',
      'Reduced motion: lifted rows do not move sideways; let go, taken out or put in, all rows are in their places at once; the twist is turned at once.',
      'Choosing is said as it begins, with what is chosen (“Choosing layers, …”), and as it ends (“Done choosing”); the bar is a group of that name whose count is a polite live region, and each row says that it is chosen by aria-selected, its mark being hidden from readers.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-ground-raised',
    '--pu-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-accent',
    '--pu-accent-soft',
    '--pu-focus-ring',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-shadow-float',
    '--pu-type-sm',
    '--pu-control-sm',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-ease-out',
    '--pu-layers-row-line',
    '--pu-layers-drop',
    '--pu-layers-find',
    '--pu-layers-path',
    '--pu-layers-scroll-edge',
    '--pu-layers-drop-depth',
  ],
  doDont: [
    { do: 'Part every two rows with a straight hairline, chosen rows included, the rows themselves square.', dont: 'Round the rows and draw a line only between chosen ones: the line bends at the corners and a run of rows reads as a block.' },
    { do: 'Map your own kinds to names, icons and the seven hues.', dont: 'Build an editor’s kinds into the tree.' },
    { do: 'Apply onMove and onRename to your document as one step each.', dont: 'Keep a second copy of the tree in the panel.' },
  ],
  size: 50150,
};
