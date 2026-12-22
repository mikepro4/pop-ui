'use client';
// The words of the colour parts (Swatch, ColourPicker, ColourValue, Stops): kept in a module of their own, read only by those
// parts. A consumer replaces any of them through MessagesProvider's `colour`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type ColourMessages = {
  /** The picker's name, and what a change of a colour is called where nothing else names it. */
  colour: string;
  code: string;
  pickFromScreen: string;
  /** Said when the key that picks from the screen is pressed where nothing can. */
  cannotPick: string;
  inUse: string;
  recent: string;
  /** The heading of named colours that are in no group. */
  palette: string;
  /** The field's name, and its two values'. */
  strengthAndLight: string;
  strength: string;
  light: string;
  hue: string;
  opacity: string;
  lightness: string;
  chroma: string;
  /** The colour as it was when the picker opened. */
  before: string;
  notAColour: string;
  /** Shown and said when a colour was asked for past what a screen shows. */
  broughtIn: string;
  /** A named colour chosen, as a history names it. */
  link: (name: string) => string;
  unlink: string;
  copyColour: string;
  pasteColour: string;
  /** What a reader hears of a colour once it is changed: its code, its name if it follows one, its description. */
  said: (code: string, name: string | null, described: string) => string;
  /** A colour in plain words, from its OKLCH: lightness 0 to 1, chroma, hue in degrees. */
  describe: (lightness: number, chroma: number, hue: number) => string;

  // Stops
  /** A stop, as a reader hears it: "Colour 2 of 3: Lagoon, #3CB4C8, at 50%". */
  stop: (n: number, count: number, colour: string, at: string) => string;
  /** The chosen stop's row, and its colour's field: "Colour 2". */
  stopName: (n: number) => string;
  /** The field of a stop's place. */
  stopPlace: string;
  /** What a history calls each change; the first is a line of the menu too. */
  addStop: string;
  moveStop: string;
  changeStop: string;
  removeStop: string;
  /** Lines of the menu, and what a history calls them. */
  evenStops: string;
  reverseStops: string;
  fewerStops: string;
  /** Beside "Fewer colours": from how many to how many. */
  fewerFromTo: (from: number, to: number) => string;
  copyStops: string;
  pasteStops: string;
  /** The button of the menu. */
  moreStops: (label: string) => string;
  /** Said after a change of one stop: "Move colour, 2 of 3 at 46%". */
  stopSaid: (change: string, n: number, count: number, at: string) => string;
  /** Said after a change of the whole: "Reverse the order, 3 colours". */
  stopsSaid: (change: string, count: number) => string;
  /** Said once a stop is taken away; `undo`, what taking it back is called: "Colour 2 taken away. Undo Remove colour brings it
   *  back". Say your own where yours cannot be undone. */
  stopTaken: (n: number, undo: string) => string;
  /** Why no stop is added, and why none is taken away. */
  stopsFull: (most: number) => string;
  noRoomForStop: string;
  twoStopsLeast: string;
  /** Said of a pasted text that holds no two colours. */
  noColours: string;
  /** Under the bar of a sequence read round a loop. */
  loopCloses: string;
};

/** The round of hues in twelve words: each from its first degree of OKLCH's hue to the next one's; pink runs on past 0. */
const HUES: readonly (readonly [from: number, word: string])[] = [
  [0, 'pink'],
  [14, 'red'],
  [42, 'orange'],
  [72, 'amber'],
  [98, 'yellow'],
  [116, 'yellow-green'],
  [136, 'green'],
  [168, 'blue-green'],
  [222, 'sky blue'],
  [252, 'blue'],
  [282, 'violet'],
  [314, 'magenta'],
  [345, 'pink'],
];

/** Under this chroma no hue is seen; under the next one it is seen as greyish. */
const NO_HUE = 0.018;
const LITTLE_HUE = 0.055;

const describe: ColourMessages['describe'] = (lightness, chroma, hue) => {
  const shade = lightness < 0.42 ? 'dark ' : lightness > 0.82 ? 'light ' : '';
  if (chroma < NO_HUE) return lightness < 0.12 ? 'black' : lightness > 0.97 ? 'white' : `${shade}grey`;
  const word = HUES.findLast(([from]) => (((hue % 360) + 360) % 360) >= from)![1];
  return `${shade}${chroma < LITTLE_HUE ? 'greyish ' : ''}${word}`;
};

export const COLOUR_MESSAGES: ColourMessages = {
  colour: 'Colour',
  code: 'Code',
  pickFromScreen: 'Pick from the screen',
  cannotPick: 'This browser cannot pick a colour from the screen',
  inUse: 'In use',
  recent: 'Recent',
  palette: 'Palette',
  strengthAndLight: 'Strength and light',
  strength: 'Strength',
  light: 'Light',
  hue: 'Hue',
  opacity: 'Opacity',
  lightness: 'Lightness',
  chroma: 'Chroma',
  before: 'Before',
  notAColour: 'Not a colour: nothing changed',
  broughtIn: 'Brought in to what a screen shows',
  link: (name) => `Follow ${name}`,
  unlink: 'Unlink',
  copyColour: 'Copy colour',
  pasteColour: 'Paste colour',
  said: (code, name, described) => [code, name, described].filter(Boolean).join(', '),
  describe,

  stop: (n, count, colour, at) => `Colour ${n} of ${count}: ${colour}, at ${at}`,
  stopName: (n) => `Colour ${n}`,
  stopPlace: 'Place',
  addStop: 'Add a colour',
  moveStop: 'Move colour',
  changeStop: 'Change colour',
  removeStop: 'Remove colour',
  evenStops: 'Spread evenly',
  reverseStops: 'Reverse the order',
  fewerStops: 'Fewer colours',
  fewerFromTo: (from, to) => `${from} to ${to}`,
  copyStops: 'Copy as CSS',
  pasteStops: 'Paste colours',
  moreStops: (label) => `More for ${label}`,
  stopSaid: (change, n, count, at) => `${change}, ${n} of ${count} at ${at}`,
  stopsSaid: (change, count) => `${change}, ${count} colours`,
  stopTaken: (n, undo) => `Colour ${n} taken away. ${undo} brings it back`,
  stopsFull: (most) => `It holds ${most} colours at most`,
  noRoomForStop: 'No room for a colour here',
  twoStopsLeast: 'Two colours are the least',
  noColours: 'No colours there: nothing changed',
  loopCloses: 'The first colour and the last are one',
};

/** The colour words in force where a part is drawn: POP UI's, with the consumer's `colour` over them. */
export function useColourMessages(): ColourMessages {
  const given = useMessages().colour;
  return useMemo(() => (given ? { ...COLOUR_MESSAGES, ...given } : COLOUR_MESSAGES), [given]);
}
