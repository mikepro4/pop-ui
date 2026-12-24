import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Cursors',
  family: 'foundations',
  release: '0.3',
  entry: '/styles.css',
  exports: [],
  purpose: 'The pointer’s own shapes for each gesture of an editor, with the rule for each: the arrow for what is pressed, a resize cursor by direction, the turning arrow drawn for its corner, grab and grabbing for the view and for a grip, text for words. A system cursor wherever the system’s is right; drawn ones only where it has none.',
  anatomy: [
    { part: 'Arrow', measure: 'default: buttons, rows, menus, tiles, the picture, a layer being moved; a link in running text keeps the browser’s hand, and a Plate that is a button or a link shows it too' },
    { part: 'Resize', measure: 'ew-resize, ns-resize, nwse-resize, nesw-resize: a handle by the direction it pulls on screen (a turned box takes the nearest of the eight directions), a value’s letter or name being scrubbed (ew), the playhead on its ruler (ew)' },
    { part: 'Edge', measure: 'col-resize and row-resize: a panel’s edge (PanelGroup)' },
    { part: 'Turn', measure: 'A drawn arc with a head at each end, 24 px, hot spot 12 12: black with a white edge, so it reads on any picture; one drawing in eight directions, the one nearest the corner’s direction on screen used' },
    { part: 'Grab', measure: 'grab while Space is held over a CanvasView, grabbing while it pans; grab too on a grip: a ListItem’s, a Sheet’s grabber, a gradient’s stop, a transition’s chip, the Minimap’s window', note: 'A layer moved on the canvas keeps the arrow' },
    { part: 'Words', measure: 'text over words being typed' },
    { part: 'Copy and refused', measure: 'copy over a gradient’s bar, where a press adds a stop; not-allowed there when it takes no more' },
    { part: 'Aim and wait', measure: 'crosshair on the ColourPicker’s field; progress over a control that is loading; zoom-in and zoom-out are tokens for a zoom by press of your own' },
  ],
  api: `@layer pop-ui.tokens {
  :root {
    --pu-cursor-arrow: default;
    --pu-cursor-resize-ew: ew-resize;
    --pu-cursor-resize-ns: ns-resize;
    --pu-cursor-resize-nwse: nwse-resize;
    --pu-cursor-resize-nesw: nesw-resize;
    --pu-cursor-edge-col: col-resize;
    --pu-cursor-edge-row: row-resize;
    --pu-cursor-grab: grab;
    --pu-cursor-grabbing: grabbing;
    --pu-cursor-text: text;
    --pu-cursor-copy: copy;
    --pu-cursor-refused: not-allowed;
    --pu-cursor-aim: crosshair;
    --pu-cursor-wait: progress;
    --pu-cursor-zoom-in: zoom-in;
    --pu-cursor-zoom-out: zoom-out;
    --pu-cursor-turn-nw: alias;
  }
}
@layer pop-ui.base {
  :root[data-pu-gesture="carry"] {
    --pu-cursor-now: var(--pu-cursor-arrow);
  }
  :root[data-pu-gesture="copy"] {
    --pu-cursor-now: var(--pu-cursor-copy);
  }
  :root[data-pu-gesture="refused"] {
    --pu-cursor-now: var(--pu-cursor-refused);
  }
  :root[data-pu-gesture="pan"] {
    --pu-cursor-now: var(--pu-cursor-grabbing);
  }
  :root[data-pu-gesture="resize-ew"] {
    --pu-cursor-now: var(--pu-cursor-resize-ew);
  }
  :root[data-pu-gesture="resize-ns"] {
    --pu-cursor-now: var(--pu-cursor-resize-ns);
  }
  :root[data-pu-gesture="resize-nwse"] {
    --pu-cursor-now: var(--pu-cursor-resize-nwse);
  }
  :root[data-pu-gesture="resize-nesw"] {
    --pu-cursor-now: var(--pu-cursor-resize-nesw);
  }
  :root[data-pu-gesture="edge-col"] {
    --pu-cursor-now: var(--pu-cursor-edge-col);
  }
  :root[data-pu-gesture="edge-row"] {
    --pu-cursor-now: var(--pu-cursor-edge-row);
  }
  :root[data-pu-gesture="turn-n"] {
    --pu-cursor-now: var(--pu-cursor-turn-n);
  }
  :root[data-pu-gesture="turn-ne"] {
    --pu-cursor-now: var(--pu-cursor-turn-ne);
  }
  :root[data-pu-gesture="turn-e"] {
    --pu-cursor-now: var(--pu-cursor-turn-e);
  }
  :root[data-pu-gesture="turn-se"] {
    --pu-cursor-now: var(--pu-cursor-turn-se);
  }
  :root[data-pu-gesture="turn-s"] {
    --pu-cursor-now: var(--pu-cursor-turn-s);
  }
  :root[data-pu-gesture="turn-sw"] {
    --pu-cursor-now: var(--pu-cursor-turn-sw);
  }
  :root[data-pu-gesture="turn-w"] {
    --pu-cursor-now: var(--pu-cursor-turn-w);
  }
  :root[data-pu-gesture="turn-nw"] {
    --pu-cursor-now: var(--pu-cursor-turn-nw);
  }
}`,
  example: `/* A handle of your own: its cursor at rest, by a token (or by data-pu-cursor="resize-ew" on the element). */
.my-knob { cursor: var(--pu-cursor-resize-ew); }

/* While it drags, set data-pu-gesture="resize-ew" on <html> and take it off at the end: POP UI holds the cursor.
   What of yours should stand back meanwhile can hear the same mark. */
:root[data-pu-gesture] .my-hint { visibility: hidden; }`,
  contract: [
    'A system cursor wherever the system has the right one; a drawn cursor only for turning, which no system has. It is drawn the first time a place that turns is pointed at; until then, and where the page’s policy lets no picture through, --pu-cursor-turn-* is the system’s alias.',
    'At rest a part marks itself with data-pu-cursor; during a gesture on the canvas, on a PanelGroup’s edge or on the chat’s window the part writes data-pu-gesture on <html> and removes it at the end or the cancel, so the cursor holds when the pointer runs off a handle and over a panel. usePointerDrag does not write it: a handle of your own does, in onStart, onEnd and onCancel. The !important of the gesture rule sits inside @layer pop-ui, so it beats a consumer’s ordinary rules only for the gesture’s length.',
    'data-pu-gesture takes carry, copy, refused, pan, the resize, edge and turn names; copy and refused are there for your own drags.',
    'A resize cursor follows the direction on screen: a handle of a box turned 30° takes the nearest of the eight directions to where it pulls; a turn cursor the nearest of the eight drawings.',
    'Moving a layer on the canvas keeps the arrow.',
    'Never: a hand on a Button or an IconButton; a drawn cursor where a system one exists.',
  ],
  states: [],
  keys: [
    { keys: 'Space Drag', does: 'In a CanvasView that has the keyboard (or with keys="window"): grab while Space is held over the picture, grabbing while it pans.' },
  ],
  pointer: [
    'Hover a handle: its resize or turn cursor at once (no delay).',
    'Drag on the canvas, a panel’s edge or the chat’s window: the gesture’s cursor holds over everything until release or Esc.',
  ],
  touch: [
    'None: a finger has no cursor, and nothing is drawn where one would be.',
  ],
  a11y: {
    role: 'None: a cursor is a pointer’s sign and is not read.',
    name: 'None.',
    says: 'Nothing: what a gesture does is said by its part (a handle’s name, say).',
    notes: [
      'A cursor must not be the only sign: say what a gesture does in the handle’s name too.',
      'Forced colours: system cursors are the system’s; the drawn turn cursor keeps its black and white, legible on any ground.',
    ],
  },
  tokens: [
    '--pu-cursor-arrow',
    '--pu-cursor-resize-ew',
    '--pu-cursor-resize-ns',
    '--pu-cursor-resize-nwse',
    '--pu-cursor-resize-nesw',
    '--pu-cursor-edge-col',
    '--pu-cursor-edge-row',
    '--pu-cursor-grab',
    '--pu-cursor-grabbing',
    '--pu-cursor-text',
    '--pu-cursor-copy',
    '--pu-cursor-refused',
    '--pu-cursor-aim',
    '--pu-cursor-wait',
    '--pu-cursor-zoom-in',
    '--pu-cursor-zoom-out',
    '--pu-cursor-turn-nw',
  ],
  doDont: [
    { do: 'Keep the arrow on buttons, rows and tiles.', dont: 'Set cursor: pointer on every pressable thing.' },
    { do: 'Hold the gesture’s cursor on <html> for the whole drag.', dont: 'Let the cursor fall back to the arrow when the pointer slips off a small handle.' },
    { do: 'Use the drawn turn cursor nearest the corner’s direction.', dont: 'Show one turning arrow for all four corners of a turned box.' },
  ],
};
