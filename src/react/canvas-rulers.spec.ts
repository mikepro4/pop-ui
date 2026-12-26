import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Rulers',
  family: 'canvas',
  release: '0.3',
  entry: '/draft',
  exports: [
    'CanvasRulers',
    'CanvasRulersProps',
  ],
  purpose: 'The rulers and guides of a CanvasView by themselves, for an application that draws and moves its own picture: tell it the frame’s size and where the frame is drawn now, and it marks the frame’s units along two edges, and has guides pulled out of them, moved, typed and taken away. A CanvasView has them already, by its `rulers` and `guides`.',
  anatomy: [
    { part: 'Rulers', measure: '20 px along the top and the left of the element it is put in, drawn as a CanvasView’s: a number at least 56 px from the next, ten marks to a number, the extent of what is chosen in the selection’s colour at a third', note: 'Where the two meet is nothing' },
    { part: 'Guide', measure: 'A line of 1 px in --pu-canvas-guide from its ruler to the far edge; 3 px, with its number in a pill by the ruler, under a hand and with the keyboard' },
    { part: 'What takes a press', measure: 'The two rulers, and 4 px at each side of a guide for a pointer that hovers; under a finger the guide’s end on its ruler, 14 px at each side', note: 'All the rest of it lets a press through to your picture' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Box, FramePlace, Size: see Hit-test interface.
// Commit: see useValue.
// Guide: see View.

/**
 * The rulers and guides of a CanvasView by themselves, over a picture the application draws and moves: put it last in the
 * element the picture is drawn in, which is positioned, and tell it the view.
 */
export function CanvasRulers(props: CanvasRulersProps): JSX.Element;

export type CanvasRulersProps = {
  /** The frame's own size in its units: 1920 by 1080. */
  frame: Size;
  /** Where the frame is drawn now, in the pixels of the area the rulers lie over: how many of them one unit takes, and
   *  where the frame's corner stands. Give it anew in the same drawing that moves the picture. */
  place: FramePlace;
  /** The rulers along the top and the left. Default true; false leaves the guides alone. */
  rulers?: boolean;
  /** Lines across the picture, in the frame's units. */
  guides?: readonly Guide[];
  /** All the guides as a gesture has them now, at most once a frame. */
  onGuidesInput?(guides: readonly Guide[], gesture: string): void;
  /** Given: guides are pulled, moved, typed and taken away, each one step; \`from\` undoes it. Return \`false\` when you do not
   *  take it. */
  onGuidesCommit?(c: Commit<readonly Guide[]>): void;
  onGuidesCancel?(from: readonly Guide[], gesture: string): void;
  /** The extent of what is chosen, in the frame's units, marked on both rulers. */
  selection?: Box | null;
  ref?: Ref<HTMLDivElement>;
};`,
  contract: [
    'Put it last in the element your picture is drawn in, which is positioned (position: relative will do) and as large as what is seen of the picture. It fills that element.',
    '`place` is where the frame is drawn now: `scale`, the pixels one unit of the frame takes, and `x` and `y`, where the frame’s corner stands in that element. Any scale and any place will do: it is never fitted, held or changed here. Give it in the same drawing that moves the picture, and the rulers and guides move with it; under a guide in the hand too, which stays under the hand.',
    '`guides`, onGuidesInput, onGuidesCommit and onGuidesCancel are as a CanvasView’s: at most one input a frame, then one commit, or one cancel (Esc, a lost pointer, a second finger, a guide you take away meanwhile). Without onGuidesCommit the guides are only shown.',
    'A guide in the hand is held within 6 px by the frame’s edges and its middle, and else stands on whole units; with ⌃ it goes freely, by tenths. It never leaves the frame, however far the hand goes.',
    'A guide goes when it is let go of on the ruler it came from; with rulers={false}, out of the element.',
    '`selection` is the box of what is chosen, in the frame’s units: its extent is marked on both rulers.',
    'A press on a ruler or a guide is its own and does not go on to a React handler round it. A listener that you add to that element with addEventListener hears it first: leave alone a press whose target is inside `.pu-canvas-rulers`.',
    'What you move lines up with the guides by your own doing: they are yours, in `guides`.',
    'Never: takes a press on your picture beside a guide; zooms, pans or answers the wheel; draws anything into the picture.',
  ],
  states: [
    { state: 'rest', shows: 'The rulers at the place they are told, and the guides.' },
    { state: 'hover', shows: 'A guide under the mouse: 3 px, its number, the cursor of the way it goes. A ruler: the cursor of the guide it gives.' },
    { state: 'active', shows: 'A guide in the hand: the same, following it. Over its ruler it is faint, and its pill says “Take the guide away”.' },
    { state: 'focus', shows: 'A ruler: its ring. A guide: 3 px and its number.' },
    { state: 'only shown', shows: 'Without onGuidesCommit: the rulers and the lines, and nothing to press.' },
  ],
  keys: [
    { keys: '↵', does: 'On a ruler (each is a stop of ⇥): adds a guide in the middle of the frame, and goes to it. On a guide: types its place, a number or a sum.' },
    { keys: '←', does: 'On an upright guide: one unit back; with ⇧ ten, with ⌥ a tenth; held, one step of history. On a level one: to the guide before.' },
    { keys: '→', does: 'The same, on; or to the guide after.' },
    { keys: '↑', does: 'On a level guide: one unit up, as ←. On an upright one: to the guide before.' },
    { keys: '↓', does: 'The same, down; or to the guide after.' },
    { keys: '⌫', does: 'On a guide: takes it away, and the keyboard goes to its ruler, where ⌫ does nothing more.' },
    { keys: 'Esc', does: 'A guide in the hand goes back; else from a guide to the element round all of them.' },
  ],
  pointer: [
    'Drag out of the top ruler: a level guide; out of the left one: an upright one. Drag a guide: move it; onto its ruler: take it away.',
    'Double press on a guide: type its place. Right click on it: its menu (Type its place, Take the guide away). On a ruler a right click is left to what is round it.',
  ],
  touch: [
    'Drag out of a ruler: a guide; a guide’s end on its ruler: move it, or take it away. A hold on it: its menu, where its place is typed.',
    'In the picture a finger is your picture’s, over a guide too.',
    'Nothing starts in the outer 16 px of the screen’s sides (the system’s Back): leave the left ruler clear of them.',
  ],
  a11y: {
    role: 'A group: each ruler a button, each guide a slider, with one stop of ⇥ among them.',
    name: '“Guides”; “Top ruler: add a level guide”; “Upright guide”, “Level guide”. In your words by CanvasMessages, through MessagesProvider’s `canvas`.',
    says: 'A guide let go of: “Upright guide, 480”; taken away: “The guide is taken away”.',
    notes: ['Nothing of the rulers or guides moves by itself.'],
  },
  tokens: [
    '--pu-canvas-guide',
    '--pu-canvas-select',
    '--pu-canvas-halo',
    '--pu-ground-panel',
    '--pu-line',
    '--pu-ink-3',
    '--pu-over-ground',
    '--pu-over-ink',
    '--pu-rulers-size',
    '--pu-guide-line',
  ],
  doDont: [
    { do: 'Use CanvasView with `rulers` where POP UI may fit, zoom and pan the picture.', dont: 'Lay this over a CanvasView.' },
    { do: 'Give `place` in the drawing that moves the picture.', dont: 'Give it a frame later: the rulers would trail the picture.' },
  ],
  size: 40168,
};
