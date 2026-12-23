'use client';
// The words of the Scenes view and of the Minimap: kept in a module of their own, read only by those parts, so a page
// without them pays nothing for them. A consumer replaces any of them through MessagesProvider's `scenes`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type ScenesMessages = {
  /** The view's name, when it is given no label. */
  scenes: string;
  /** The toolbar of the acts. */
  acts: string;
  /** A scene said: "Scene 4, Opening, 3 seconds". */
  sceneAt: (n: number, name: string, seconds: number) => string;
  /** An act said: "The crossing, 6 scenes, 42 seconds". */
  act: (name: string, count: number, seconds: number) => string;
  /** How many there are, beside the ruler: "45 scenes". */
  scenesCount: (count: number) => string;
  /** How many scenes and how long, beside an act's name and beside the strip: "6 scenes · 0:42". */
  scenesHold: (count: number, length: string) => string;
  /** Said with several chosen: "3 scenes, 9.5 seconds". */
  scenesChosen: (count: number, seconds: number) => string;
  /** The film's ruler, a slider whose value is the moment. */
  filmTime: string;
  /** That moment said: "1:12.40, scene 7 of 45, The keeper". */
  filmAt: (moment: string, n: number, of: number, name: string) => string;
  /** A tile drawn wider than its scene lasts. */
  widened: string;
  /** The film has no scene. */
  noScenes: string;
  /** Find: the field's name and its placeholder, what it kept ("2 of 45"), and that it kept none. */
  findScene: string;
  numberOrName: string;
  found: (count: number, of: number) => string;
  noScene: (query: string) => string;
  /** Under a finger: the button and the sheet of numbers. */
  goTo: string;
  goToScene: string;
  findShort: string;
  allScenes: string;
  allShort: string;
  addScene: string;
  addShort: string;
  /** What a drag of a tile's end, an arrow with ⌥ or a carried scene is called in the history. */
  sceneLength: string;
  /** The same, on the row where it is typed. */
  lengthShort: string;
  moveScene: string;
  /** Said after a move: "Opening moved, 3 of 45"; of several, "3 scenes moved, 5 to 7 of 45". */
  sceneMoved: (name: string, count: number, place: number, of: number) => string;
  /** The menu of a scene, and of an act. */
  openScene: string;
  renameScene: string;
  duplicateScene: string;
  splitAtPlayhead: string;
  /** Why it cannot be: "The playhead is not inside this scene". */
  playheadElsewhere: string;
  addSceneAfter: string;
  changeLength: string;
  deleteScene: string;
  fitAct: string;
  /** How ready a scene is, as its tile says it. `share` is from 0 to 1. */
  ready: {
    waiting: string;
    loading: (share: number | undefined) => string;
    failed: (reason: string | undefined) => string;
  };
  /** The band under the ruler: "12 of 45 scenes ready". */
  scenesReady: (count: number, of: number) => string;
  /** The Minimap: its name, and what it shows. */
  wholeLength: string;
  showing: (from: string, to: string, length: string) => string;
};

/** A length said: "3 seconds", "0.5 seconds", "2 minutes 57 seconds". */
export function saidLength(seconds: number): string {
  const t = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 100) / 100 : 0;
  const many = (n: number, word: string): string => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
  if (t < 60) return many(t, 'second');
  const whole = Math.round(t);
  const rest = whole % 60;
  return `${many(Math.floor(whole / 60), 'minute')}${rest ? ` ${many(rest, 'second')}` : ''}`;
}

const scenesOf = (count: number): string => (count === 1 ? '1 scene' : `${count.toLocaleString('en')} scenes`);

export const SCENES_MESSAGES: ScenesMessages = {
  scenes: 'Scenes',
  acts: 'Acts',
  sceneAt: (n, name, seconds) => `Scene ${n}${name ? `, ${name}` : ''}, ${saidLength(seconds)}`,
  act: (name, count, seconds) => `${name}, ${scenesOf(count)}, ${saidLength(seconds)}`,
  scenesCount: scenesOf,
  scenesHold: (count, length) => `${scenesOf(count)} · ${length}`,
  scenesChosen: (count, seconds) => `${scenesOf(count)}, ${saidLength(seconds)}`,
  filmTime: 'Time in the film',
  filmAt: (moment, n, of, name) => `${moment}, scene ${n} of ${of}${name ? `, ${name}` : ''}`,
  widened: 'Drawn wider than it lasts',
  noScenes: 'No scenes yet',
  findScene: 'Find or go to a scene',
  numberOrName: 'Find or go to',
  found: (count, of) => `${count} of ${of}`,
  noScene: (query) => `No scene holds “${query}”`,
  goTo: 'Go to',
  goToScene: 'Go to a scene',
  findShort: 'Find',
  allScenes: 'The whole film in view',
  allShort: 'All',
  addScene: 'Add a scene',
  addShort: 'Scene',
  sceneLength: 'Scene length',
  lengthShort: 'Length',
  moveScene: 'Move scene',
  sceneMoved: (name, count, place, of) => (count === 1 ? `${name || 'Scene'} moved, ${place} of ${of}` : `${scenesOf(count)} moved, ${place} to ${place + count - 1} of ${of}`),
  openScene: 'Open',
  renameScene: 'Rename',
  duplicateScene: 'Duplicate',
  splitAtPlayhead: 'Split at the playhead',
  playheadElsewhere: 'The playhead is not inside this scene',
  addSceneAfter: 'Add a scene after',
  changeLength: 'Change length…',
  deleteScene: 'Delete',
  fitAct: 'Fit the act',
  ready: {
    waiting: 'waiting',
    loading: (share) => (share === undefined ? 'loading' : `loading, ${Math.round(share * 100)}%`),
    failed: (reason) => (reason ? `could not load: ${reason}` : 'could not load'),
  },
  scenesReady: (count, of) => `${count} of ${scenesOf(of)} ready`,
  wholeLength: 'The whole length: press or drag to move the view',
  showing: (from, to, length) => `Showing ${from} to ${to} of ${length}`,
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `scenes` over them. */
export function useScenesMessages(): ScenesMessages {
  const given = useMessages().scenes;
  return useMemo(() => (given ? { ...SCENES_MESSAGES, ...given, ready: { ...SCENES_MESSAGES.ready, ...given.ready } } : SCENES_MESSAGES), [given]);
}
