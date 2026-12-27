import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LayerRow',
  family: 'structure',
  release: '0.2',
  entry: '/react',
  exports: [
    'LayerRow',
    'LayerRowProps',
    'middleCut',
  ],
  purpose: 'One row of the layers tree: the twist, the kind, the name cut in the middle so both its start and its end stay readable, its marks (keyed, moves, loading, failed, the consumer’s tags) and its two actions. Straight, with a line along its top, so that rows read as rows.',
  anatomy: [
    { part: 'Row', measure: '28 px tall (comfortable 32, touch 52), full width, radius 0; a straight line of --pu-hairline in --pu-layers-row-line (default --pu-line) along its top, but on the first row', note: 'The fill of hover and chosen is a plain rectangle under the line: nothing bends at a corner' },
    { part: 'Indent', measure: '4 px, then 12 px per level to the sixth, then 6 px per level' },
    { part: 'Twist', measure: '16 px of room (a 20 × 28 target), a 12 px chevron in ink 3 (ink 2 on the row’s hover) turning 90° when open in 200 ms; empty for a layer without children' },
    { part: 'Kind', measure: '20 × 20 px tile, 2 px after the twist, radius 5 as a superellipse, its hue at 14% with the kind’s icon at 14 px in the hue (touch 28 and 20)' },
    { part: 'Name', measure: '6 px after the kind, 12 px weight 450 in ink 2 (ink 1 on hover and chosen; touch 15); cut in the middle: of a name over 16 letters the end keeps 11, or from a word near there, and the start ends in an ellipsis; in a narrower row the end keeps 7, and in the narrowest the start stands alone, so that it never has less than the end' },
    { part: 'Marks', measure: '6 px apart before the actions, or in their room while those are hidden, where a mark only tells (all but loading and failed), and hidden as they show; in this order: “#1”, “#2” in ink 3 where a name repeats among its neighbours (ordinal); each tag its 12 px icon and count at 10 px weight 600 in its hue; the key diamond 12 px in the key colour, or without keys a 6 px ring in ink 3 for moves; a 12 px ring filling by its share for loading; a 6 px danger dot for failed' },
    { part: 'Actions', measure: 'The lock and the eye, 20 × 20 px, 2 px apart, 4 px from the end (touch 44 × 44, 8 px apart, the eye always shown, the lock only when closed); at a desk hidden until the row is hovered or has the keyboard’s focus, their space always kept; shown at rest when on (locked, hidden, solo), and at 40% when a group round it is hidden or locked' },
    { part: 'Mark', measure: 'While several are being chosen (`choosing`, draft): a round 18 px mark in the eye’s place; the lock shows only on a locked row and takes no press' },
  ],
  api: `import type { HTMLAttributes, JSX, Ref } from 'react';
// LayerKind, LayerNode: see Layers.
// MenuEntry: see Menu.

export function LayerRow(props: LayerRowProps): JSX.Element;

/**
 * A long name cut in the middle: past 16 letters the end keeps 11, or 7 in a narrow place (\`keeps\`), or it begins with a word
 * near there, so a number or a year stays whole; the start gives way. Of letters as wide as they are tall (Chinese, Japanese,
 * Korean) it keeps 7, and 4. Null when the name is short enough to stand whole, or has no place near its end where it can be
 * cut: it then gives way at its end.
 */
export function middleCut(name: string, keeps?: 11 | 7): {
  head: string;
  tail: string;
} | null;

export type LayerRowProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onToggle'> & {
  node: LayerNode;
  kind: LayerKind;
  depth: number;
  /** The tree pattern's counts: the row's level (1 at the top), its group's size, its place in it. */
  level: number;
  setSize: number;
  posInSet: number;
  hasChildren?: boolean;
  open?: boolean;
  selected?: boolean;
  /** A group holding the selection: a quieter fill. */
  holdsSelected?: boolean;
  focused?: boolean;
  /** Its name is a field. Set to false, or the row taken away, while a name is being typed: what was typed is kept, as
   *  leaving the field or a press elsewhere keeps it, and onRenameEnd is told. Only Esc puts the name back. */
  renaming?: boolean;
  /** What a name emptied in the field is: put back (default), or the name "" (onRenameEnd('')). */
  emptyName?: 'cancel' | 'commit';
  lifted?: boolean;
  dropInto?: boolean;
  /** Another layer is solo: this one dimmed. */
  dimmed?: boolean;
  /** A group it stands in is hidden: drawn dimmed as a hidden row, its eye shown faint and not pressed. The eye still
   *  acts on the layer itself. */
  hiddenByGroup?: boolean;
  /** A group it stands in is locked: its lock shown faint and not pressed. */
  lockedByGroup?: boolean;
  solo?: boolean;
  /** Words of a find to mark in the name. */
  query?: string;
  /** "#2" when the name repeats among its neighbours. */
  ordinal?: number;
  nameCut?: 'middle' | 'end';
  onToggle?(all: boolean): void;
  /** The typed name, or null when put back ("" only with emptyName="commit"): at ↵, at Esc, on leaving the field, and
   *  when the field is taken away while a name is typed (\`renaming\` set to false, the row unmounted). \`held\`: a press
   *  elsewhere kept it and left the keyboard in the field (a finger's, a toolbar's), so \`renaming\` may stay as it is:
   *  what is typed next ends again, and with nothing more typed the field's leaving gives null. */
  onRenameEnd?(name: string | null, held?: boolean): void;
  onEye?(solo: boolean): void;
  onLock?(): void;
  /** The row's own menu lines. Left out or false: inside a context-menu provider, the registry's menu for a layer. */
  menu?: readonly MenuEntry[] | false;
  /** As its menu opens, before its lines are read: the tree chooses the row (a right click chooses first). */
  onMenu?(): void;
  /** Under a finger, a hold lifts the row (a carry may follow; a still release opens the menu). Left out, a hold opens
   *  the menu at once. */
  onLift?(): void;
  /** Draft, and may still change. Several rows are being chosen by a finger: this one shows whether it is, in the place of
   *  its eye, and its lock only says that it is locked. */
  choosing?: boolean;
  /** Draft, and may still change. A finger or a pen held still on the row (and let go, where a hold lifts it), in place of
   *  its menu. */
  onHold?(): void;
  ref?: Ref<HTMLDivElement>;
};`,
  contract: [
    'A row draws; the tree decides. Every press goes out through its callbacks, to its Layers or to a tree of your own; the row never changes the node.',
    'The name is cut in the middle by default: the end of a name tells layers apart (“Background light left”, “Background light right”), so it stands whole and the start gives way, for as long as the start keeps at least as much; the whole name is the row’s accessible name, and the tooltip of a name of more than 16 letters. While a find marks its words (query), or with nameCut="end", a name gives way at its end.',
    'middleCut(name) is that cut for a list of your own: the two halves, or null for a name that stands whole. Draw them side by side in one line, the first with an ellipsis where it gives way and the last with its width kept, both with their spaces (white-space: pre). In a narrow place middleCut(name, 7) keeps less of the end. The whole name goes to its reader and its tooltip.',
    'The actions keep their space at every state, so the name never moves when the row is hovered; they are not tab stops (the row’s keys and menu reach them).',
    'A line along the top of every row but the first, straight and the same at every state; the fill of hover, chosen and “into” lies under it as a plain rectangle.',
    'Hidden: the name in the disabled ink and the kind tile at 40%, the eye shown crossed; hidden by a group round it, the same with the eye faint and not crossed. Away (not seen at the playhead): the name in italics and ink 3. Solo: the eye shows its solo mark in the accent and Layers dims every other row (dimmed) to 38%.',
    'Marks are signs, never targets: a failed layer’s reason is in the row’s description and in a tooltip on its dot, which takes no focus.',
    'While several are being chosen (`choosing`, draft) it shows whether it is one of them; what a press then does is the tree’s.',
    'Never: a radius on the row; a coloured stripe along its start for its kind or its state; a name that wraps; a mark that moves the name.',
  ],
  states: [
    { state: 'rest', shows: 'The name in ink 2, the kind tile in its hue, the line along its top.' },
    { state: 'hover', shows: 'The well’s fill under the line and the name in ink 1, in 140 ms; the actions shown at once.' },
    { state: 'pressed', shows: 'The press fill, on a row that is not chosen.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the row’s straight edges, when focus came from the keyboard.' },
    { state: 'chosen', shows: 'The accent’s soft fill under its line, the name in ink 1: there at once, and gone at once. Only the fill under a pointer fades.' },
    { state: 'dragging', shows: 'Lifted, in its own place: the raised ground with a shadow and 4 px toward the end side. The group it would drop into: the accent’s soft fill with a 1.5 px accent ring.' },
    { state: 'disabled', shows: 'Locked: the lock shown at rest in ink 2.' },
    { state: 'mixed', shows: 'A group holding chosen layers: the accent at 7% under its line.' },
    { state: 'keyed', shows: 'The key diamond at its end in the key colour.' },
    { state: 'error', shows: 'Failed: a 6 px danger dot; the reason on rest and in the description.' },
    { state: 'loading', shows: 'A 12 px whole ring filling by its share, or a whole-circle Spinner while waiting.' },
  ],
  keys: [
    { keys: '⇧ F10', does: 'With focus on the row: its menu (the Menu key too).' },
    { keys: '↵', does: 'While its name is typed (renaming): keep it. On the row, as every key but the menu’s, it is the tree’s that holds it (Layers).' },
    { keys: 'Esc', does: 'While its name is typed: put the name back.' },
  ],
  pointer: [
    'Its parts take the tree’s presses: the twist, the name (a double-click renames), the eye and the lock.',
    'Right click: its menu (`menu`, or a context-menu provider’s for a layer), after onMenu.',
    'Rest 350 ms on a name of more than 16 letters: the whole name; on the lock or the eye: what it does and its key.',
  ],
  touch: [
    'A 52 px row: the twist a 44 px target, the kind 28, the name 15 px, the eye always shown at 44 px and the lock only when closed, 8 px apart: an open lock would take the name’s room, and is in the row’s menu.',
    'A long press (450 ms) lifts the row where onLift is given, and a release without moving then opens its menu; without onLift the menu opens at once.',
    'With `onHold` (draft), a finger or a pen held on the row calls it in place of its menu: at the hold itself, or where onLift is given, as it is let go without moving.',
  ],
  a11y: {
    role: 'treeitem with aria-level, aria-setsize, aria-posinset, aria-selected and, for a group, aria-expanded.',
    name: 'The whole name, then messages.layers.kindLayer(kind): “Title, text layer”.',
    says: 'Its marks are its description, in a fixed order: “keyed, moves, loading, 40%, could not be drawn: …, hidden, locked”, then the tags’ labels with their counts; in a hidden or locked group, “hidden by its group”, “locked by its group”. Its level, its place and its group’s size are attributes, so they hold in a list drawn in part.',
    notes: [
      'Its eye and lock are pointer shortcuts hidden from readers (aria-hidden, never in the tab order), so no control sits inside the treeitem; hiding and locking are reached by the tree’s ⇧ ⌘ H and ⇧ ⌘ L and by the row’s menu, and the row’s description says “hidden”, “locked”.',
    ],
  },
  tokens: [
    '--pu-line',
    '--pu-layers-row-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-press',
    '--pu-accent',
    '--pu-accent-soft',
    '--pu-focus-ring',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-key',
    '--pu-danger',
    '--pu-kind',
    '--pu-ground-raised',
    '--pu-type',
    '--pu-type-sm',
    '--pu-icon-sm',
    '--pu-icon-md',
    '--pu-radius-md',
    '--pu-corner-shape',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-layerrow-h',
    '--pu-layerrow-indent',
    '--pu-layerrow-kind',
    '--pu-layerrow-act',
    '--pu-layerrow-tint',
    '--pu-layerrow-act-gap',
    '--pu-layerrow-acts',
    '--pu-layerrow-twist',
    '--pu-layerrow-twist-hit',
    '--pu-layerrow-depth',
  ],
  doDont: [
    { do: 'Keep the row square with a line along its top.', dont: 'Round the row or draw its line as a box-shadow on one edge.' },
    { do: 'Cut a long name in the middle so its end stays.', dont: 'Cut every name at its end, so “Background light left” and “Background light right” read the same.' },
  ],
  size: 35432,
};
