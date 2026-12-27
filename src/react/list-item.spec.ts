import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ListItem',
  family: 'values',
  release: '0.3',
  entry: '/draft',
  exports: [
    'ListItem',
    'ListItemProps',
    'ListItemsProps',
    'ListItems',
  ],
  purpose: 'One item of a list of a thing’s parts (a paint, a shadow, a light, an effect): a grip to put it in order, a lead (its swatch or kind), its name, its one inline control, its toggles and a ⋯ menu that removes it. The items are kept by id, so whatever is keyed or linked to an item goes with it when the order changes.',
  anatomy: [
    { part: 'Row', measure: '28 px tall (comfortable 32, touch 52), full width, radius 0; a straight hairline along its top between every two items, chosen ones included', note: 'Hover and chosen are a plain rectangle of fill under the line' },
    { part: 'Grip', measure: 'With onMove: 16 px at the start, the row’s height, six dots in ink 3; shown on hover and focus, its space always kept (touch: always shown, 24 px of room with a target of 44 × 52 that reaches over the lead)' },
    { part: 'Lead', measure: 'What you give (a swatch, a kind’s tile), in 14 px of room or more, 4 px after the grip; it takes no press of its own' },
    { part: 'Name', measure: '12 px in ink 2 (ink 1 on hover and chosen), cut at its end with an ellipsis, the whole name in its tooltip and accessible name; 8 px after the lead' },
    { part: 'Key mark', measure: 'With keyed: a 12 px diamond in the key colour, 6 px after the name' },
    { part: 'Control', measure: 'Optional: one inline control (a Value for its strength) before the actions, 72 px wide (down to 48 where there is no room), 8 px from the name' },
    { part: 'Actions', measure: 'Your toggles (hide, lock) as 20 px IconButtons 2 px apart, then the ⋯ IconButton 20 px, 4 px from the end (touch 44, 8 apart, always shown); shown on hover and focus, a pressed toggle always' },
    { part: 'Drop line', measure: 'While dragging: a straight 2 px accent line with square ends at the boundary it lands on' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Keyed: see Value.
// MenuEntry: see Menu.
// Commit: see useValue.

/** One item, and ListItem.List (also the named export ListItems: a server component reaches a client component's parts
 *  only by their own names). */
export const ListItem: ((props: ListItemProps) => JSX.Element) & {
  List: (props: ListItemsProps) => JSX.Element;
};

export type ListItemProps = {
  /** The item's lasting id: keys, links and menus address the item by it, never by its place. */
  id: string;
  label: string;
  /** Before the name: a swatch, a kind tile. A mark, which takes no press of its own: under a finger the grip's target
   *  reaches over it. */
  lead?: ReactNode;
  /** One inline control (its strength), before the actions, \`--pu-listitem-control\` wide. A hold on it, or on any button of the item, is its
   *  own and never lifts the item: the grip, the name and the item's bare ground do. */
  children?: ReactNode;
  /** Toggles as IconButtons (hide, lock), in kept space; one that is on (\`pressed\`) shows at rest. */
  actions?: ReactNode;
  /** For an item alone, or in a list that is not given \`selected\`. */
  selected?: boolean;
  /** Keys in time somewhere in this item: the key diamond as a mark. */
  keyed?: Keyed;
  /** Switched off (hidden): the name in the disabled ink. */
  off?: boolean;
  /**
   * The ⋯ menu's lines before Remove (Duplicate, Move to top). Inside a context-menu provider the registry's \`extend\`
   * lines for a \`listitem\` follow them. false: no lines of the item's own, Remove neither (⌫ still removes); inside a
   * provider the registry's menu for a \`listitem\` answers. Either way the item is chosen first.
   */
  menu?: readonly MenuEntry[] | false;
  /** Remove: the ⋯ menu's last line, in the danger ink, and ⌫. Left out, no Remove (unless the list's \`onRemove\` is
   *  given). Return \`false\` when you keep it, or ask first: the keyboard stays on it, and it can be asked for again
   *  at once. */
  onRemove?(): void;
  /** true, or the reason, shown on rest: not choosable, carried or removed, its control and its actions still. */
  disabled?: boolean | string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type ListItemsProps = {
  /** Names the list: "Lights". */
  label: string;
  /** The items' ids in their order. */
  order: readonly string[];
  /** One commit per move: value the new order, from the order before. Left out, no grips and no drag. */
  onMove?(commit: Commit<readonly string[]>): void;
  /**
   * Whether these may go there: \`value\`, the order they would leave, from the order before. true, or why not in words:
   * then nothing moves, and the words are shown where they would have gone and said. Asked as a carry goes on, once for
   * each place it comes to, and once for a move by the keys.
   */
  mayMove?(move: {
    ids: readonly string[];
    value: readonly string[];
    from: readonly string[];
  }): true | string;
  /** Selecting: an item pressed, ⇧ a range, ⌘ one in or out. */
  selected?: readonly string[];
  onSelect?(ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void;
  /** Several at once (default true). */
  multiple?: boolean;
  /**
   * One act of removing, however many items it takes out: every id in one call, so that it can be one step of history.
   * Given, it is called in place of the items' own onRemove, which each hear one call. Items asked for and still here
   * are not asked for again for 400 ms (a store that applies it late). Return \`false\` when you keep them, some of them,
   * or ask first: the keyboard stays on the item it was on, and they can be asked for again at once. Should that item
   * leave after all, the keyboard goes to the one in its place.
   */
  onRemove?(ids: readonly string[]): void;
  /** Whether these may be taken out: true, or why not in words, which are shown by the item and said; then neither onRemove
   *  is called. */
  mayRemove?(ids: readonly string[]): true | string;
  /** Items still coming: drawn as that many still rows. */
  loading?: number;
  children?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The list that orders, chooses and parts the items with lines: ListItem.List. */
export function ListItems(props: ListItemsProps): JSX.Element;`,
  contract: [
    'Order (with onMove): dragging the grip (3 px of slop, usePointerDrag) carries the item, or every chosen item when the grip’s item is chosen; the carried rows stay in place, drawn lifted, and the drop line moves by style: React hears the start and the end; released, one onMove({ value: the new order, from: the order before, gesture: "drag:n", label: messages.lists.reorder(label) }) unless nothing moved. Esc puts it back. ⌥ ↑ ↓ move the chosen items one place (the focused one when none is chosen), one commit a press.',
    'With mayMove a move may be refused in words: asked once for each place a carry comes to, and at a press of ⌥ ↑ ↓. Where it may not go no line is drawn and the words stand there; let go, nothing is committed, and they are said.',
    'With mayRemove a removing may be refused in words, by ⌫ and by the menu alike: they are shown on the item and said, and no onRemove is called.',
    'Its keys go with it: the list speaks only in ids, so a consumer that keys an item’s values by its id (“lights:l7:strength”), never by its place (“lights:2:strength”), keeps every key, link and menu with the item through any reorder. A consumer keyed by place must remap its keys in onMove.',
    'Remove: the ⋯ menu’s last line, in the danger ink, and ⌫. Both take every chosen item when the item is one of them. The list’s onRemove hears one call with every id; without it each item’s own onRemove hears one call, so apply each to the latest list. Return false to keep an item or to ask first; the undo is yours to offer (a Toast). The keyboard goes to the item in its place.',
    'Choosing is never a step of history: a press chooses one, ⇧ a range, ⌘ toggles; ↑ ↓ move the choice. A press on the one chosen item sends nothing.',
    'The inline control keeps its own contract (a Value commits as it would anywhere); a press on the control does not choose the item unless it is a plain press on its well.',
    'Straight rows with a real border-top between every two; the grip and the actions keep their space so the name never moves when the row is hovered.',
    'Never: a radius on a row; an item addressed by its index in a commit.',
  ],
  states: [
    { state: 'rest', shows: 'Straight rows with hairlines, names in ink 2, leads in their colours; grip and actions hidden in kept space.' },
    { state: 'hover', shows: 'The well’s fill under the line, the name in ink 1, the grip and actions shown in 140 ms.' },
    { state: 'pressed', shows: 'The press fill on an item that is not chosen; the row does not scale.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the row’s straight edges (keyboard only).' },
    { state: 'dragging', shows: 'The carried rows lifted in their places (the raised ground, a shadow, 4 px toward the end side), the straight drop line at the boundary.' },
    { state: 'let go', shows: 'Every item in its new place at once, seen on its way there for 140 ms: those between close up, the carried ones pass over them on the raised ground. The next drag, a key that goes through the items or another order ends it.' },
    { state: 'taken out, put in', shows: 'Every item in its place at once, seen on its way there for 200 ms. One that is taken out leaves a picture of itself that fades where it stood in 100 ms; one that is new, or back by an undo, comes in after that, in 140 ms. More than 24 at a time, and another list, are there at once.' },
    { state: 'disabled', shows: 'All the row holds at 40%; not chosen, carried or removed, its control and actions inert; the reason, when given as words, on rest. An item switched off (off) only has its name in the disabled ink.' },
    { state: 'keyed', shows: 'A 12 px key diamond after the name in the key colour: filled (here), or an outline with a dot (some).' },
    { state: 'loading', shows: 'The list’s loading: as many rows still coming, each of a row’s height with one quiet bar, hairlines between.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The item before or after, chosen.' },
    { keys: '⇧ ↑ ↓', does: 'Grow or shrink the range from the anchor.' },
    { keys: '⌥ ↑ ↓', does: 'Move the chosen items one place up or down (the focused one when none is chosen): one commit a press.' },
    { keys: '⌫', does: 'Remove the chosen items, when they can be removed (⌦ too). In a list without onSelect: the focused item.' },
    { keys: 'Space', does: 'Choose the focused item.' },
    { keys: 'Home', does: 'The first item, chosen.' },
    { keys: 'End', does: 'The last item, chosen.' },
    { keys: 'Esc', does: 'During a drag: put the items back.' },
    { keys: '⇥', does: 'From the item to its inline control, then its actions, then out of the list.' },
    { keys: '⇧ F10', does: 'The item’s ⋯ menu, from the item or its buttons.' },
  ],
  pointer: [
    'Press an item: choose it; ⇧: a range; ⌘: in or out.',
    'Drag the grip: order; Esc puts it back.',
    'Press ⋯: the item’s menu with Remove last.',
    'Right click an item: it is chosen first, unless it is one of the chosen, then the same menu; never the browser’s.',
    'Rest on a cut name: its whole name.',
  ],
  touch: [
    'Long press, then drag: held 450 ms on the grip, the name or its bare ground (not on a control) the item lifts; moved more than 8 px it is carried, released without moving its menu opens as a sheet of lines.',
    '52 px rows, the grip, the toggles and ⋯ always shown as 44 px targets 8 px apart; a tap chooses.',
  ],
  a11y: {
    role: 'A list (role list) of listitems, each a group labelled by its name holding its control and buttons; the grip is a button “Reorder Light 2” with ⌥ ↑ and ⌥ ↓ in aria-keyshortcuts, out of the tab order.',
    name: 'The list by `label`; each item by its name.',
    says: 'The group “Light 2” is described by its state: “chosen, off, keyed”, “Keyframes at other moments”, the reason it is disabled. After a move a polite live region says “Light 2 moved to 1 of 4” (messages.lists.movedTo).',
    notes: [
      'The list is one tab stop, the focused item; its control and its ⋯ and toggles follow by ⇥, those of the other items are out of the tab order.',
      'Reduced motion: lifted rows do not move sideways; let go, taken out or put in, all are in their places at once.',
    ],
  },
  tokens: [
    '--pu-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-press',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-danger',
    '--pu-key',
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-type',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-ease-out',
    '--pu-listitem-h',
    '--pu-listitem-grip',
    '--pu-listitem-lead',
    '--pu-listitem-drop',
    '--pu-listitem-name',
    '--pu-listitem-control',
    '--pu-listitem-control-least',
    '--pu-listitem-scroll-edge',
    '--pu-listitem-act',
    '--pu-listitem-act-gap',
    '--pu-listitem-acts',
  ],
  doDont: [
    { do: 'Address items by a lasting id, so their keys and links move with them.', dont: 'Key an item’s values by its place in the list.' },
    { do: 'Remove at once and offer Undo.', dont: 'Ask “Remove this light?” for something Undo takes back.' },
    { do: 'Keep the rows square with a line along each top.', dont: 'Round the rows and draw a line only between chosen ones.' },
  ],
  size: 41065,
};
