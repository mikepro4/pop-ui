'use client';
// The picture's parts' words (the Frame and its handles, Lights, PlainLights): kept here and read by those parts
// alone, so a part of another family does not carry them. A consumer replaces any of them with MessagesProvider's
// `picture`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

/** The picture family's words (messages.picture): the Frame's and its handles', Lights' names, commit labels, tools
 *  and menus, and PlainLights' name. */
export type PictureMessages = {
  lights: string;
  light: (n: number) => string;
  shadow: (n: number) => string;
  lightsCount: (n: number) => string;
  lightsChosen: (n: number) => string;
  sequence: string;
  paint: string;
  across: string;
  down: string;
  length: string;
  width: string;
  angle: string;
  strength: string;
  bend: string;
  sBend: string;
  edge: string;
  ground: string;
  shape: string;
  advanced: string;
  move: string;
  shift: string;
  zoom: string;
  turn: string;
  addLight: string;
  addLightHere: string;
  duplicate: string;
  delete: string;
  mirror: string;
  mirrorAll: string;
  spread: string;
  bendHandles: string;
  switchOff: string;
  switchOn: string;
  lock: string;
  unlock: string;
  chooseEvery: string;
  atMost: (max: number) => string;
  combined: string;
  /** A handle's role, said after its name: "Light 2, handle". */
  handle: string;
  /** A place said in words: "across 0.41, down 0.62". */
  place: (x: number, y: number) => string;
  /** Said of a handle or a light that is chosen. */
  chosen: string;
  /** The words a light's colour and the reading's row are named by. */
  colour: string;
  reading: string;
  /** The commit of a light moved up or down the list. */
  order: string;
  /** The whole's shift, as two rows. */
  shiftAcross: string;
  shiftDown: string;
  /** The heading of the whole's numbers when no light is chosen. */
  arrangement: string;
  /** Why Delete is off with one light left, and why Spread is off with fewer than three. */
  lastLight: string;
  spreadNeeds: string;
  /** A commit said with what it changed: "Length, Light 2". */
  didTo: (label: string, what: string) => string;
  /** PlainLights' name when none is given: what it draws. */
  drawn: (lights: number, reading: 'sequence' | 'paint') => string;
  /** Why a tool leaves a light alone: it is locked. */
  locked: string;
};

/** A number for words: at most two decimals, no trailing zeros, a minus sign that is a minus. */
const said = (n: number): string => (Number.isFinite(n) ? String(Math.round(n * 100) / 100).replace('-', '\u2212') : '\u2014');

/** PlainLights' name when none is given: kept apart, so PlainLights carries this sentence and not the whole table. */
export function drawnWords(lights: number, reading: 'sequence' | 'paint'): string {
  return `Combined gradient of ${lights === 1 ? '1 light' : `${lights} lights`}, ${reading === 'paint' ? 'as paint' : 'through a sequence'}`;
}

export const PICTURE_MESSAGES: PictureMessages = {
  lights: 'Lights',
  light: (n) => `Light ${n}`,
  shadow: (n) => `Shadow ${n}`,
  lightsCount: (n) => (n === 1 ? '1 light' : `${n} lights`),
  lightsChosen: (n) => (n === 1 ? '1 light chosen' : `${n} lights chosen`),
  sequence: 'Sequence',
  paint: 'Paint',
  across: 'Across',
  down: 'Down',
  length: 'Length',
  width: 'Width',
  angle: 'Angle',
  strength: 'Strength',
  bend: 'Bend',
  sBend: 'S-bend',
  edge: 'Edge',
  ground: 'Ground',
  shape: 'Shape',
  advanced: 'Advanced',
  move: 'Move',
  shift: 'Shift',
  zoom: 'Zoom',
  turn: 'Turn',
  addLight: 'Add a light',
  addLightHere: 'Add a light here',
  duplicate: 'Duplicate',
  delete: 'Delete',
  mirror: 'Mirror',
  mirrorAll: 'Mirror all',
  spread: 'Spread',
  bendHandles: 'Bend handles',
  switchOff: 'Switch off',
  switchOn: 'Switch on',
  lock: 'Lock',
  unlock: 'Unlock',
  chooseEvery: 'Choose every light',
  atMost: (max) => `At most ${max} lights`,
  combined: 'Combined gradient',
  handle: 'handle',
  place: (x, y) => `across ${said(x)}, down ${said(y)}`,
  chosen: 'Chosen',
  colour: 'Colour',
  reading: 'Reading',
  order: 'Order',
  shiftAcross: 'Shift across',
  shiftDown: 'Shift down',
  arrangement: 'Arrangement',
  lastLight: 'The last light stays',
  spreadNeeds: 'Three lights or more',
  didTo: (label, what) => `${label}, ${what}`,
  drawn: drawnWords,
  locked: 'Locked',
};

/** The picture's words in force where a part is drawn: these, with any the consumer gave. */
export function usePictureMessages(): PictureMessages {
  const given = useMessages().picture;
  return useMemo(() => (given ? { ...PICTURE_MESSAGES, ...given } : PICTURE_MESSAGES), [given]);
}
