'use client';
// What a lane drawn over a film's strip is handed by the Scenes view it stands in: the strip as it is drawn, the scenes
// on it, and the view's own way of telling their lengths, for what changes two of them at once. The lane puts what is
// its own where the stage says and moves it each time the stage is painted; the strip does not know what stands there.
import { createContext } from 'react';
import type { Tempo } from '../time/beats.ts';
import type { SceneSnap, SceneSnapAt } from './scene-hands.ts';
import type { Lasting, Scene, SceneLength, ScenePlaces } from './scene-places.ts';
import type { FilmStage } from './scene-stage.ts';

/** What a lane asks of the scenes under it, whoever makes them longer or shorter. */
export type CutRule = {
  /** The fewest frames a scene (by its place in the film) may last with what is laid on it. */
  least(scene: number): number;
  /** Where a scene's end lands, asked for at a moment of the film as the strip reads it. */
  lands(scene: number, seconds: number, at: Pick<SceneSnapAt, 'pps' | 'keys'>): number;
};

export type FilmLane = {
  stage: FilmStage;
  /** As they are drawn: as given, or as the last commit left them while a store that applies it late is silent. */
  scenes: readonly Scene[];
  /** They run into one another by their transitions: the strip is as long as the film plays, and a scene gives way to the
   *  next where that one comes in, which is before its own end. */
  overlap: boolean;
  /** The same scenes as the strip was given them, each with what of it the next is over. */
  timed: readonly Lasting[];
  /** The scene that is open. */
  open: string;
  /** Where they stand, at rest. */
  places: ScenePlaces;
  fps: number;
  tempo: Tempo | undefined;
  snap: SceneSnap | undefined;
  touch: boolean;
  /** The word for seconds ("s"), and the language numbers are written in. */
  second: string;
  language: string;
  /** A hand holds the strip, or the moment on its map. */
  busy(): boolean;
  /** Lays down the lane's rule for the scenes' ends; null, once the lane is gone. */
  rule(rule: CutRule | null): void;
  /**
   * A gesture over the lengths of scenes, told as the view tells its own: an input as it goes, then one commit or one
   * cancel. `send` tells the application and hands back what it answered; it is given a scene's length as the
   * application has it, which is what a cancel puts back.
   */
  tell(lengths: readonly SceneLength[], how: 'input' | 'commit' | 'cancel', send: (was: (scene: string) => number | undefined) => unknown): void;
  /** The place over the strip, for a lane inside a part of the application's: the view cannot see it among its children. */
  take(give: (place: HTMLElement | null) => void): () => void;
};

/** The thing of a lane's an element is in: it has hands of its own. Null on the strip itself. */
export const laneThing = (el: Element): Element | null => el.closest('[data-pu-join]');

/** Given by a ScenesView to what it holds. */
export const FilmLaneContext = createContext<FilmLane | null>(null);
/** Drawn over the strip already: a direct child of the view, which says so of itself. */
export const OverStripContext = createContext(false);

/** Where a ScenesView draws a part given to it as a child, by the static `filmPlace` of its component: over its strip; or, with none, in its map's place. */
export type FilmPlace = 'strip';
