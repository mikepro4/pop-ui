'use client';
// The words of the parts that stand on a picture: CanvasView and its read-out, SelectionBox, TurnHandle. Kept in a module
// of their own and read only by those parts. A consumer replaces any of them through MessagesProvider's `canvas`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type CanvasMessages = {
  /** The region a picture is looked at in, when it is given no name. */
  canvas: string;
  /** The read-out's name, before its number: "Zoom, 60%". */
  zoom: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  actualSize: string;
  toSelection: string;
  /** The zoom as it is shown and said: "60%". */
  zoomOf: (percent: number) => string;
  /** What a commit is called in the history. */
  move: string;
  resize: string;
  turn: string;
  /** What is chosen, by its name and how many it is: "Title, chosen. The arrow keys move it." */
  selected: (name: string, count: number) => string;
  /** A thing with no name of its own, and several at once. */
  thing: string;
  things: (count: number) => string;
  /** On the read-out of a locked thing, and said after its name. */
  locked: string;
  isLocked: string;
  /** Said after a move: "Title, 120, 48"; after a resize: "541 by 406"; after a turn. */
  placeOf: (name: string, x: number, y: number) => string;
  sizeOf: (w: number, h: number) => string;
  turnedTo: (degrees: number) => string;
  /** The read-out's: the size at rest and while it changes, the angle while a thing is turned ("−8°"). */
  size: (w: number, h: number) => string;
  angle: (degrees: number) => string;
  /** The rulers and the guides over a picture, and a guide by its axis: `x` stands upright, `y` lies level. */
  guides: string;
  guide: (axis: 'x' | 'y') => string;
  /** A ruler as a button (`x`: across the top): pressed by the keyboard it adds a guide. */
  rulerOf: (axis: 'x' | 'y') => string;
  /** What a commit of the guides is called in the history. */
  addGuide: string;
  moveGuide: string;
  removeGuide: string;
  /** The line of a guide's menu that has its place typed, and the name of the field it is typed in. */
  placeGuide: string;
  placeOfGuide: (guide: string) => string;
  /** Said after a guide is dropped, and once it is taken away. */
  guideIs: (guide: string, at: string) => string;
  guideGone: string;
};

/** A number as it is read: with a minus that is seen and said as one. */
const read = (n: number): string => (n < 0 ? `−${-n}` : String(n));

export const CANVAS_MESSAGES: CanvasMessages = {
  canvas: 'Picture',
  zoom: 'Zoom',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  actualSize: '100%',
  toSelection: 'Zoom to the selection',
  zoomOf: (percent) => `${percent}%`,
  move: 'Move',
  resize: 'Resize',
  turn: 'Turn',
  selected: (name, count) => (count > 1 ? `${name}, chosen. The arrow keys move them.` : `${name}, chosen. The arrow keys move it.`),
  thing: 'One thing',
  things: (count) => `${count} things`,
  locked: 'Locked',
  isLocked: 'It is locked.',
  placeOf: (name, x, y) => `${name}, ${read(x)}, ${read(y)}`,
  sizeOf: (w, h) => `${w} by ${h}`,
  turnedTo: (degrees) => `Turned to ${read(degrees)} ${Math.abs(degrees) === 1 ? 'degree' : 'degrees'}`,
  size: (w, h) => `${w} × ${h}`,
  angle: (degrees) => `${read(degrees)}°`,
  guides: 'Guides',
  guide: (axis) => (axis === 'x' ? 'Upright guide' : 'Level guide'),
  rulerOf: (axis) => (axis === 'x' ? 'Top ruler: add a level guide' : 'Left ruler: add an upright guide'),
  addGuide: 'Add a guide',
  moveGuide: 'Move the guide',
  removeGuide: 'Take the guide away',
  placeGuide: 'Type its place',
  placeOfGuide: (guide) => `${guide}, its place`,
  guideIs: (guide, at) => `${guide}, ${at}`,
  guideGone: 'The guide is taken away',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `canvas` over them. */
export function useCanvasMessages(): CanvasMessages {
  const given = useMessages().canvas;
  return useMemo(() => (given ? { ...CANVAS_MESSAGES, ...given } : CANVAS_MESSAGES), [given]);
}
