'use client';
// The words of PictureField, Focus, FontPicker and StyleTiles, kept in a module of their own and read only by those parts. A
// consumer replaces any of them through MessagesProvider's `pictures`. (The controls drawn on a picture, the Frame's and
// the lights', have theirs in picture-messages.ts.)
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

/** An edge of the part of a picture that is kept. */
export type CropEdge = 'left' | 'top' | 'right' | 'bottom';

export type PicturesMessages = {
  // ------------------------------------------------------------------------------------------------ PictureField
  /** The name of an empty field, where a picture's would stand. */
  noPicture: string;
  /** The word on the button: with no picture, and with one. */
  choose: string;
  replace: string;
  /** What the button does, and its name by the field's: "Picture: replace the picture". */
  choosePicture: string;
  replacePicture: string;
  doesFor: (label: string, does: string) => string;
  /** The other two ways to give it a file, said with the button's name and shown on rest. */
  dropOrPaste: string;
  /** The first line of its menu, which opens the device's chooser. */
  chooseLine: string;
  replaceLine: string;
  remove: string;
  /** Over the field while a file is held over it: with no picture yet, and with one. */
  dropFirst: string;
  dropHere: string;
  reading: string;
  tryAgain: string;
  /** A file that is not of the kinds asked for: why is `wrongKind`. */
  notTaken: (why: string) => string;
  /** Why a file was not taken: the kinds that are, as words ("PNG, JPEG"), or none when any picture is. */
  wrongKind: (kinds: string) => string;
  // ------------------------------------------------------------------------------------------------------- Focus
  /** The part's name, and the label of a commit that moved the point. */
  focus: string;
  /** The point's name, and where it is: "The point kept in view, across 62%, down 38%". */
  focusPoint: string;
  focusAt: (across: string, down: string) => string;
  /** The point's two numbers. */
  focusAcross: string;
  focusDown: string;
  /** The part kept: a corner's name, and the label of a commit that moved one. */
  crop: string;
  /** An edge, before its place: "left 8%". */
  cropEdge: Readonly<Record<CropEdge, string>>;
  /** An edge's number: "Crop left". */
  cropNumber: (edge: string) => string;
  /** The names of the crop's two pairs of numbers. */
  cropAcross: string;
  cropDown: string;
  /** The letters in the numbers' fields. */
  letters: Readonly<Record<'across' | 'down' | CropEdge, string>>;
  moveCrop: string;
  /** Menu lines: the crop taken away; the point back in the middle. */
  showWhole: string;
  pointToMiddle: string;
  /** The part a box of another shape keeps: "Kept for 9:16". */
  keptFor: (ratio: string) => string;
  /** Said after a commit: "Crop, left 8%, top 6%". */
  nowAt: (what: string, where: string) => string;
  // -------------------------------------------------------------------------------------------------- FontPicker
  /** In the field while no family is chosen. */
  chooseFont: string;
  searchFonts: string;
  /** The count while the families are still coming, and once they are here. */
  fetchingFonts: string;
  fonts: (count: number) => string;
  noFont: (query: string) => string;
  /** The heading over the whole list, under the pinned groups. */
  allFonts: string;
  /** The names of the two lines of filters, for a reader. */
  kindsOfFont: string;
  onlyFonts: string;
  /** The kinds offered when none are given, by category, in this order. */
  kinds: Readonly<Record<string, string>>;
  /** A filter, and a row's hint. */
  variable: string;
  axes: (count: number) => string;
  widthAxis: string;
  italics: string;
  script: string;
  anyScript: string;
  /** A script's name in words, for one given by a code: { latin: 'Latin' }. Left out, it is shown as given. */
  scripts: Readonly<Record<string, string>>;
  uploadFont: string;
  copyFamilyName: string;
  /** Said after a commit: "Font: Space Grotesk". */
  fontIs: (label: string, family: string) => string;
  // -------------------------------------------------------------------------------------------------- StyleTiles
  findStyle: string;
  /** The chips' name for a reader, and the first of them. */
  kindsOfStyle: string;
  allStyles: string;
  /** Said as the search or the group changes. */
  styles: (count: number) => string;
  noStyle: (query: string) => string;
  /** The button that opens them all. */
  moreStyles: (count: number) => string;
};

export const PICTURES_MESSAGES: PicturesMessages = {
  noPicture: 'No picture',
  choose: 'Choose',
  replace: 'Replace',
  choosePicture: 'choose a picture',
  replacePicture: 'replace the picture',
  doesFor: (label, does) => `${label}: ${does}`,
  dropOrPaste: 'Or drop one here, or paste it',
  chooseLine: 'Choose…',
  replaceLine: 'Replace…',
  remove: 'Remove',
  dropFirst: 'Drop it here',
  dropHere: 'Drop to replace',
  reading: 'Reading the picture',
  tryAgain: 'Try again',
  notTaken: (why) => `Not taken: ${why}`,
  wrongKind: (kinds) => (kinds ? `it takes ${kinds}` : 'it is not a picture'),
  focus: 'Focus',
  focusPoint: 'The point kept in view',
  focusAt: (across, down) => `across ${across}, down ${down}`,
  focusAcross: 'Focus across',
  focusDown: 'Focus down',
  crop: 'Crop',
  cropEdge: { left: 'left', top: 'top', right: 'right', bottom: 'bottom' },
  cropNumber: (edge) => `Crop ${edge}`,
  cropAcross: 'Crop left and right',
  cropDown: 'Crop top and bottom',
  letters: { across: 'X', down: 'Y', left: 'L', right: 'R', top: 'T', bottom: 'B' },
  moveCrop: 'Move the crop',
  showWhole: 'Show it whole',
  pointToMiddle: 'Reset the point to the middle',
  keptFor: (ratio) => `Kept for ${ratio}`,
  nowAt: (what, where) => `${what}, ${where}`,
  chooseFont: 'Choose a font',
  searchFonts: 'Search fonts',
  fetchingFonts: 'Fetching the fonts',
  fonts: (count) => (count === 1 ? '1 font' : `${count.toLocaleString('en')} fonts`),
  noFont: (query) => (query ? `No font called “${query}”` : 'No font has all of these'),
  allFonts: 'All fonts',
  kindsOfFont: 'Kind of font',
  onlyFonts: 'Only fonts with',
  kinds: { 'sans-serif': 'Sans', serif: 'Serif', display: 'Display', handwriting: 'Handwriting', monospace: 'Mono' },
  variable: 'Variable',
  axes: (count) => `${count} axes`,
  widthAxis: 'Width axis',
  italics: 'Italics',
  script: 'Script',
  anyScript: 'Any script',
  scripts: {},
  uploadFont: 'Upload a font',
  copyFamilyName: 'Copy the family’s name',
  fontIs: (label, family) => `${label}: ${family}`,
  findStyle: 'Search styles',
  kindsOfStyle: 'Kind of style',
  allStyles: 'All',
  styles: (count) => (count === 1 ? '1 style' : `${count.toLocaleString('en')} styles`),
  noStyle: (query) => (query ? `No style called “${query}”` : 'No styles here'),
  moreStyles: (count) => `All ${count.toLocaleString('en')}`,
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `pictures` over them. */
export function usePicturesMessages(): PicturesMessages {
  const given = useMessages().pictures;
  return useMemo(
    () =>
      given
        ? {
            ...PICTURES_MESSAGES,
            ...given,
            cropEdge: { ...PICTURES_MESSAGES.cropEdge, ...given.cropEdge },
            letters: { ...PICTURES_MESSAGES.letters, ...given.letters },
          }
        : PICTURES_MESSAGES,
    [given],
  );
}
