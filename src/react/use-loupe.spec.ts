import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useLoupe',
  family: 'hooks',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Loupe',
    'LoupePaint',
    'LoupePlace',
    'useLoupe',
  ],
  purpose: 'A loupe over a finger that places something on a picture: what the finger covers, twice as large, painted by a function of yours. For a point of your own; SelectionBox, TurnHandle and Handle have one of their own (`loupe`).',
  anatomy: [
    { part: 'Glass', measure: 'A true circle of 112 px (--pu-loupe-size) with the floating shadow, over everything, taking no press' },
    { part: 'Edge', measure: 'A light ring of 2 px and a dark one of 1 px inside it, seen on any picture' },
    { part: 'Middle', measure: 'An 8 px ring, light and dark, round the place itself' },
    { part: 'Place', measure: '28 px clear of the finger, straight over it; near the window’s top it goes round the finger, always as far from it; never nearer than 8 px to the window’s edge or its safe top' },
  ],
  api: `import type { RefObject } from 'react';
// Point: see Hit-test interface.

/**
 * A loupe for a point of your own that a finger moves over a picture. \`SelectionBox\`, \`TurnHandle\` and \`Handle\` have one of
 * their own (\`loupe\`). \`stands\`: an element of the picture, whose theme it takes. \`paint\`: left out, it never shows. Show it
 * at every move of a finger, and hide it as the finger lifts or the gesture is taken back; it goes with the part as well. It
 * is for the eye alone: a reader hears nothing of it.
 */
export function useLoupe(stands: RefObject<Element | null>, paint?: LoupePaint): Loupe;

export type Loupe = {
  /**
   * Shows it over a finger at \`finger\` (clientX, clientY), with the place \`at\` of the picture in its middle. \`scale\`: how many
   * pixels of the page one of the picture's units takes, or two numbers, across and down. Call it at every move.
   */
  show(finger: Point, at: Point, scale: number | Point): void;
  /** Takes it away, at once. */
  hide(): void;
};

/**
 * Paints the picture into the loupe, at most once a frame. The context is clear, and stands in the picture's own units with
 * the place in the middle: draw the picture as you would draw all of it, \`context.drawImage(picture, 0, 0, 1920, 1080)\`
 * under a \`CanvasView\`, \`context.drawImage(picture, 0, 0, 1, 1)\` under a \`Frame\`.
 */
export type LoupePaint = (context: CanvasRenderingContext2D, place: LoupePlace) => void;

/** What the loupe shows now. */
export type LoupePlace = {
  /** The place in its middle, in the picture's own units: a \`CanvasView\`'s frame units, or shares of a \`Frame\`'s picture. */
  at: Point;
  /** How many of the loupe's pixels one of those units takes, across and down. */
  scale: Point;
  /** How wide and high it is, in CSS pixels. */
  size: number;
};`,
  contract: [
    'Two calls: show(finger, at, scale) at every move of the finger, hide() as it lifts or the gesture is taken back. The part’s own end hides it too.',
    'Your function paints into a clear canvas that already stands in the picture’s own units with the place in the middle: draw the picture as you would draw all of it. It is called at the first show, then at most once a frame, after your own update.',
    'The package knows nothing of the picture: what is not painted is not in the glass. Without `paint` it never shows.',
    'It is drawn at the end of the page’s body with the theme of the element you name, and only while it shows.',
    'Never: the system’s own loupe or colour picker; a picture of the page; a loupe for a mouse or a pen, which cover nothing.',
  ],
  states: [
    { state: 'rest', shows: 'Nothing: it is not in the page.' },
    { state: 'dragging', shows: 'The glass over the finger, the place in its middle.' },
  ],
  keys: [
    { keys: '—', does: 'None. Give the point its arrows yourself.' },
  ],
  pointer: [
    'Nothing for a mouse or a pen: call show for a finger alone (pointerType touch).',
  ],
  touch: [
    'It is the finger’s part: it follows it in the same event and goes at once on lifting.',
  ],
  a11y: {
    role: 'None: hidden from readers.',
    name: 'None.',
    says: 'Nothing; the point says its own place.',
    notes: [
      'Reduced motion: it fades in where it stands and does not grow.',
    ],
  },
  tokens: [
    '--pu-loupe-size',
    '--pu-loupe-light',
    '--pu-loupe-dark',
    '--pu-ground-sunken',
    '--pu-shadow-float',
    '--pu-duration-fast',
    '--pu-ease-out',
  ],
  doDont: [
    { do: 'Put the place the point has reached in its middle, held to the picture’s edge as the point is.', dont: 'Show the place under the finger when the point has stopped short of it.' },
    { do: 'Draw the picture from a canvas or an image you already hold.', dont: 'Draw a heavy picture anew at every frame of the drag.' },
  ],
  size: 1128,
};
