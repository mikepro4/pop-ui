import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'LayersRail',
  family: 'structure',
  release: '0.3',
  entry: '/draft',
  exports: [
    'LayersRail',
    'LayersRailProps',
  ],
  purpose: 'The layers panel folded to a 40 px rail (52 under touch) that still works: open the panel, add, find, and every top-level layer as its kind’s tile, chosen ones ringed, a group one tile with its count; a press chooses, a drag orders, resting says the name. What a person gives up by folding is the names, which come back on rest.',
  anatomy: [
    { part: 'Rail', measure: '40 px wide (touch 52; in a PanelGroup its rail’s width), full height; the panel’s surface and corners; 6 px of padding above and below' },
    { part: 'Tools', measure: 'IconButtons of 28 px (touch 44), 2 px apart, centred: open the panel, Add (with onAdd), Find a layer (with onFind). In a docked panel’s rail the dock draws the first' },
    { part: 'Rule', measure: 'A straight 20 × 1 px line of --pu-line, 8 px above and below' },
    { part: 'Tiles', measure: 'One per top-level layer, 28 × 28 targets 1 px apart (touch 44, 8 px apart); inside, the kind’s tile 20 px (inset 4 px) at its hue at 14% with the kind’s icon 14 px in the hue; the column scrolls with no bar drawn' },
    { part: 'Marks', measure: 'Chosen (it or a layer inside it): an even 1.5 px accent ring round the inner tile; a group’s count: a 13 px true pill at the tile’s foot end, 9 px weight 600 tabular in ink 2 on the panel ground with a hairline ring; keyed: a 5 px diamond of the key colour at the top end, or a 5 px danger dot in its place for a layer that could not be drawn; hidden: the tile at 40%' },
    { part: 'Foot', measure: 'Your own IconButtons (foot) at the rail’s end, 6 px under the tiles and 6 px above the edge' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// LayerFlag, LayerKind, LayerNode, LayerPlace: see Layers.
// Commit: see useValue.

export function LayersRail(props: LayersRailProps): JSX.Element;

export type LayersRailProps = {
  /** The layers to show as tiles: the top level the consumer chooses (a frame's own layers). */
  nodes: readonly LayerNode[];
  kinds: Readonly<Record<string, LayerKind>>;
  selected: readonly string[];
  onSelect(ids: string[], how: 'replace' | 'add' | 'toggle'): void;
  /** Open the panel: the rail's first button, ↵ on a tile, a double-click on the rail's ground. */
  onOpen(): void;
  /**
   * Whether the rail draws its own button that opens the panel. Default: true, but false in a docked panel's rail
   * (\`dock.rail\` in a PanelGroup), where the dock draws one already, on the spot of the panel's fold button. The other
   * ways (↵, a double-click) call onOpen either way.
   */
  openButton?: boolean;
  /** Add: the consumer's library beside the rail. Given the button itself, to open the library or a menu at it. */
  onAdd?(button: HTMLElement): void;
  /** The library is open: Add shows pressed. */
  adding?: boolean;
  /** Find a layer: the consumer opens the panel with its find, or the palette on its layers. */
  onFind?(): void;
  /** A tile dragged to another place among the top level: one commit a drop. */
  onMove?(commit: Commit<readonly LayerPlace[]>): void;
  /** Hide or show, lock or unlock from a tile's menu, as Layers does: the chosen layers when the tile is one of them,
   *  else that tile's layer; one commit an act, listing every layer it changes with its state before. */
  onHide?(commit: Commit<readonly LayerFlag[]>): void;
  onLock?(commit: Commit<readonly LayerFlag[]>): void;
  /** The tile under the pointer or the keyboard: outline its layer on the picture. */
  onHover?(id: string | null): void;
  /** The tools' keys, for their tooltips: { open: "⌥ ⌘ 1", add: "A", find: "⌘ F" }. */
  keys?: Partial<Record<'open' | 'add' | 'find', string>>;
  /** The consumer's buttons at the rail's foot. */
  foot?: ReactNode;
  /** false: no lines of the rail's own; inside a context-menu provider the registry's menu for a layer answers. */
  menu?: false;
  /** Default messages.layers.rail. */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  contract: [
    'Controlled as Layers is: nodes and selected come in, every change goes out (onSelect, onMove, onHide, onLock, onOpen, onAdd, onFind, onHover); the rail never keeps a copy, so given the same selection the rail and the unfolded panel show one.',
    'A tile stands for a top-level layer; a group is one tile, chosen when it or any layer inside it is chosen, with the count of the layers inside it hung at its foot. A press on a tile chooses it (replace), ⇧ adds, ⌘ toggles; choosing is never a step of history.',
    'With onMove, a drag of a tile after 3 px (usePointerDrag) carries that one tile along the column with a straight 2 px accent drop line between tiles; released, one onMove({ value, from, gesture: "drag:n", label }), its place now and its place before, unless nothing moved; Esc puts it back. The rail cannot drop into a group, nor move a locked layer: that needs the panel.',
    'Its first button is the panel’s way back. As the rail of a docked panel (dock.rail in a PanelGroup) it draws none (openButton): the dock draws its own on the spot of the panel’s fold button, so two presses on one spot fold and open.',
    'Past 40 tiles the column is virtual (useVirtualRows, the focused and dragged tiles pinned).',
    'Resting on a tile (350 ms) says its name, its kind (on a group, messages.layers.groupOf(count)) and its marks: keyed, loading, the reason it could not be drawn, hidden, locked.',
    'Never: a selection of its own; a kind told by colour alone (the icon says it too).',
  ],
  states: [
    { state: 'rest', shows: 'The tools, the rule, the tiles in their hues; chosen tiles ringed.' },
    { state: 'hover', shows: 'The tile’s well fill in 140 ms; the name in a tooltip at its end side after 350 ms; onHover(id) at once, and while tiles come to their places once every one stands.' },
    { state: 'pressed', shows: 'The tile gives to 0.97 in 90 ms (under touch it does not give).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the edge of the focused tile’s target (keyboard only).' },
    { state: 'dragging', shows: 'The carried tile lifted on the raised ground with a shadow; the straight drop line between tiles.' },
    { state: 'let go', shows: 'Every tile in its new place at once, seen on its way there for 140 ms, the carried one over the others.' },
    { state: 'taken out, put in', shows: 'As in Layers: the others in their places at once, seen on their way there for 200 ms, as what was taken out fades where it stood, or what is new comes in.' },
    { state: 'disabled', shows: 'A hidden layer’s tile at 40%; a locked one says so in its tooltip and is not carried.' },
    { state: 'keyed', shows: 'The 5 px key diamond at the tile’s top end.' },
    { state: 'error', shows: 'A layer that could not be drawn: a 5 px dot of the danger colour at the tile’s top end, the reason in its tooltip.' },
    { state: 'loading', shows: 'A layer loading: a whole ring round its kind’s tile, 2 px clear of it, filling by its share; waiting, a 12 px Spinner in the tile’s middle.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The tile before or after, chosen.' },
    { keys: '⇧ ↑ ↓', does: 'Add the tile before or after to the choice.' },
    { keys: 'Home', does: 'The first tile, chosen.' },
    { keys: 'End', does: 'The last tile, chosen.' },
    { keys: '⌥ ↑ ↓', does: 'Move the focused tile one place up or down (onMove): one commit a press. A locked one stays.' },
    { keys: '↵', does: 'On a tile: choose it and open the panel (onOpen). Where the keyboard goes then is yours, or the PanelGroup’s.' },
    { keys: '⇥', does: 'From the tools to the tiles (one stop), then to the foot.' },
    { keys: 'Esc', does: 'During a drag: put the tile back.' },
    { keys: '⇧ F10', does: 'The tile’s menu.' },
  ],
  pointer: [
    'Press a tile: choose it; ⇧: add; ⌘: in or out.',
    'Drag a tile: order the top level; Esc puts it back.',
    'Rest on a tile: its name, kind and marks.',
    'Right click a tile: it is chosen first, unless it is one of the chosen, then its menu: Hide and Lock (with onHide and onLock) for the chosen layers, and inside a context-menu provider the registry’s lines for a layer after them. The browser’s menu never shows on a tile.',
    'Double-click the rail’s ground: open the panel.',
  ],
  touch: [
    'The rail is 52 px with 44 px tiles 8 px apart; a swipe scrolls the tiles.',
    'A long press (450 ms) on a tile lifts it, with onMove: moved more than 8 px it is carried, released without moving its menu opens. A tile that cannot be carried opens its menu at the long press.',
  ],
  a11y: {
    role: 'A region named by its label holding a toolbar (the tools) and a listbox of tiles (multiselectable), each option named by its layer.',
    name: '`label`, default messages.layers.rail (“Layers, folded”); the tiles’ list messages.layers.layers; each tile its layer’s name.',
    says: 'A tile “Small” is described “group of 3 layers”, a tile “Title” “text layer, keyed, hidden”; each says whether it is selected and its place among them all. After a move a polite live region says “Title moved to the top, 3 of 7” (messages.layers.movedTo). The first tool is named “Open the layers”.',
    notes: [
      'One tab stop for the tiles; arrows move within; aria-setsize and aria-posinset count the whole list when virtual.',
      'Reduced motion: a tile let go, and those beside one taken out or put in, are in their places at once.',
    ],
  },
  tokens: [
    '--pu-rail',
    '--pu-ground-panel',
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-line',
    '--pu-hairline',
    '--pu-well',
    '--pu-accent',
    '--pu-key',
    '--pu-danger',
    '--pu-kind',
    '--pu-focus-ring',
    '--pu-ink-2',
    '--pu-radius-asset',
    '--pu-radius-md',
    '--pu-radius-round',
    '--pu-control-md',
    '--pu-icon-md',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-ease-out',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-layersrail-tile',
    '--pu-layersrail-inner',
    '--pu-layersrail-count',
    '--pu-layersrail-mark',
    '--pu-layersrail-tint',
    '--pu-layersrail-w',
    '--pu-layersrail-gap',
  ],
  doDont: [
    { do: 'Give the rail the same selection as the panel, through the same callbacks.', dont: 'Keep a second selection inside the rail.' },
    { do: 'Show a group as one tile with its count.', dont: 'List every layer of every group as tiles in 40 px.' },
    { do: 'Put the rail’s open button where the panel’s fold button was.', dont: 'Make a person look for the way back.' },
  ],
  size: 37830,
};
