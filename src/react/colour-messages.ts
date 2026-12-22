'use client';
// The words of the colour parts (Swatch, ColourPicker, ColourValue): kept in a module of their own, read only by those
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
};

/** The colour words in force where a part is drawn: POP UI's, with the consumer's `colour` over them. */
export function useColourMessages(): ColourMessages {
  const given = useMessages().colour;
  return useMemo(() => (given ? { ...COLOUR_MESSAGES, ...given } : COLOUR_MESSAGES), [given]);
}
