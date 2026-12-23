'use client';
// The film's ruler: time written through each scene's own scale, so a number stands where its moment is however wide
// the scene under it is drawn; the band of what is ready beneath the numbers; and the moment's flag. The numbers move
// with the strip by themselves and are drawn again only when others come into view or the strip is drawn at another
// scale, at most once a frame.
import { createElement as h, useEffect, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { tickWords } from './film-words.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { FilmAxis, FilmMoment, ScenePlaces } from './scene-places.ts';
import { runAt, type FilmStage } from './scene-stage.ts';
import { INSET, timecode } from './timeline-math.ts';
import type { LongPressHandlers } from './use-long-press.ts';

/** A number of the ruler: its moment (seconds of the film), its place on the strip, and whether it is written before its mark (the end is too near for it to follow). */
export type RulerMark = { t: number; x: number; before: boolean };

/** Two numbers never stand nearer than this, and one is this wide at most (written in frames, "01:30:00"). */
const APART = 56;
const WIDE = 40;
const WIDE_IN_FRAMES = 52;
/** How far apart numbers may be, in tenths of a second. Past the last, whole hours. */
const STEPS = [1, 5, 10, 20, 50, 100, 150, 300, 600, 1200, 3000, 6000, 18000, 36000];
/** What stands between two of them where a scene is drawn wide: the next finer step that divides it. */
const FINER: Readonly<Record<number, number>> = { 36000: 18000, 18000: 6000, 6000: 3000, 3000: 600, 1200: 600, 600: 300, 300: 150, 150: 50, 100: 50, 50: 10, 20: 10, 10: 5, 5: 1 };

/**
 * The numbers of a strip between two places on it, `from` and `to`. One step holds for the whole film: the least whose
 * numbers stand 56 px apart where a scene is drawn as long as it lasts. Between two of those, where scenes are drawn
 * wider than that, finer ones stand wherever they too have their 56 px, so no stretch of the ruler is left without.
 */
export function rulerMarks(axis: FilmAxis, places: ScenePlaces, from: number, to: number, wide = WIDE): RulerMark[] {
  if (!axis.count) return [];
  const { total, pps } = places;
  const placeOf = (tenths: number): number => {
    const { i, t } = axis.momentAt(tenths / 10);
    return axis.place(i, t);
  };
  const last = Math.floor(axis.length * 10 + 1e-6);
  const marks: RulerMark[] = [];
  let before = -Infinity;
  const add = (tenths: number, x: number): void => {
    const past = total - x < wide;
    // The end is too near: before its mark, if the one before leaves it room there; else not at all.
    if (!(past && x - before < APART + wide) && x >= from && x <= to) marks.push({ t: tenths / 10, x, before: past });
    before = x;
  };
  /** What stands between a number and the next one of its step. */
  const between = (start: number, step: number): void => {
    const finer = FINER[step];
    const a = placeOf(start);
    const b = placeOf(start + step);
    if (!finer || b - a < 2 * APART || b < from || a > to) return;
    for (let at = start; at < start + step && at <= last; at += finer) {
      const x = placeOf(at);
      if (at > start && x - placeOf(at - finer) >= APART && placeOf(at + finer) - x >= APART) add(at, x);
      between(at, finer);
    }
  };
  if (!(pps > 0)) return total >= wide ? [{ t: 0, x: 0, before: false }] : [];
  const step = STEPS.find((s) => (s / 10) * pps >= APART) ?? 36000 * Math.ceil(APART / (3600 * pps));
  const seen = axis.momentUnder(from);
  const start = Math.max(0, Math.floor(((axis.starts[seen.i]! + seen.t) * 10) / step) - 1) * step;
  for (let at = start; at <= last; at += step) {
    const x = placeOf(at);
    if (x > to) break;
    add(at, x);
    between(at, step);
  }
  return marks;
}

/** Runs of scenes that are ready, by the places of the first and the last of each. */
export function readyRuns(count: number, isReady: (i: number) => boolean): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = [];
  for (let i = 0; i < count; i += 1) {
    if (!isReady(i)) continue;
    const run = runs[runs.length - 1];
    if (run && run.to === i - 1) run.to = i;
    else runs.push({ from: i, to: i });
  }
  return runs;
}

/** A stretch of the sheet round the view, in whole steps, so that it changes only every few hundred pixels. */
const STRIDE = 512;
const stretchOf = (stage: FilmStage): { from: number; to: number } => {
  const at = stage.scroll() - INSET;
  return { from: Math.floor(at / STRIDE - 0.5) * STRIDE, to: Math.ceil((at + stage.camera.room) / STRIDE + 0.5) * STRIDE };
};

/** The numbers and their marks; in frames of so many a second, when that is how the moment is written. */
function Marks({ stage, places, language, second, fps }: { stage: FilmStage; places: ScenePlaces; language: string; second: string; fps: number | undefined }): JSX.Element {
  const [drawn, setDrawn] = useState(() => ({ places: null as ScenePlaces | null, ...stretchOf(stage) }));
  useEffect(() => {
    let frame = 0;
    const view = stage.scroller?.ownerDocument.defaultView;
    const look = (): void => {
      frame = 0;
      const next = { places: stage.camera.places, ...stretchOf(stage) };
      setDrawn((was) => (was.places === next.places && was.from === next.from && was.to === next.to ? was : next));
    };
    look();
    const stop = stage.listen(() => {
      if (!frame && view) frame = view.requestAnimationFrame(look);
    });
    return () => {
      stop();
      if (frame) view?.cancelAnimationFrame(frame);
    };
  }, [stage, places]);
  const marks = rulerMarks(stage.camera.axis, stage.camera.places, drawn.from, drawn.to, fps ? WIDE_IN_FRAMES : WIDE);
  return h(
    'span',
    { className: 'pu-scenes__counts', 'aria-hidden': true },
    marks.map(({ t, x, before }) =>
      h('span', { key: t, className: 'pu-scenes__count', 'data-before': before || undefined, style: { left: `${INSET + x}px` } as CSSProperties }, fps ? timecode(t, fps) : tickWords(t, second, language)),
    ),
  );
}

export type SceneRulerProps = {
  stage: FilmStage;
  places: ScenePlaces;
  language: string;
  /** "s". */
  second: string;
  label: string;
  /** The moment at rest: in seconds of the film, how it is written, and how it is said. */
  now: number;
  flag: string;
  said: string;
  /** The film's frames a second, when moments are written in frames. */
  fps: number | undefined;
  /** The runs of scenes that are ready; none, no band. */
  ready: readonly { from: number; to: number }[];
  readySaid: string | undefined;
  /** A right click on it, and a finger held still. */
  press: LongPressHandlers;
  /** Goes by frames: from the keys. */
  onStep(by: { frames: number } | { seconds: number } | 'start' | 'end'): void;
  ref?: RefObject<HTMLDivElement | null>;
};

export function SceneRuler(props: SceneRulerProps): JSX.Element {
  const { stage, places, onStep } = props;
  const { length } = stage.camera.axis;
  const flag = useRef<HTMLSpanElement | null>(null);
  useBrowserLayoutEffect(() => {
    stage.flag = flag.current;
    return () => {
      stage.flag = null;
    };
  }, [stage]);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const frames = event.shiftKey ? 10 : 1;
    const by = { ArrowLeft: { frames: -frames }, ArrowRight: { frames }, PageUp: { seconds: -1 }, PageDown: { seconds: 1 }, Home: 'start', End: 'end' }[event.key] as Parameters<typeof onStep>[0] | undefined;
    if (by === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onStep(by);
  };
  return h(
    'div',
    {
      className: 'pu-scenes__ruler',
      ref: props.ref,
      role: 'slider',
      tabIndex: 0,
      'aria-label': props.label,
      'aria-orientation': 'horizontal',
      'aria-valuemin': 0,
      'aria-valuemax': Math.round(length * 1000) / 1000,
      'aria-valuenow': Math.round(props.now * 1000) / 1000,
      'aria-valuetext': props.said,
      'aria-description': props.readySaid,
      // ⇧ F10 here is the timeline's, with its own menu of the ruler; so are a right click and a hold.
      'data-pu-strip': '',
      onKeyDown,
      ...props.press,
    },
    h(Marks, { stage, places, language: props.language, second: props.second, fps: props.fps }),
    props.ready.map(({ from, to }) => h(ReadyRun, { key: from, stage, places, from, to })),
    h('span', { className: 'pu-scenes__flag', ref: flag, 'aria-hidden': true }, props.flag),
  );
}

/** A stretch of the film that is ready, a line of its own colour under the numbers. */
function ReadyRun({ stage, places, from, to }: { stage: FilmStage; places: ScenePlaces; from: number; to: number }): JSX.Element {
  const line = useRef<HTMLSpanElement | null>(null);
  useBrowserLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    stage.runs.set(el, { from, to });
    return () => void stage.runs.delete(el);
  }, [stage, from, to]);
  const { left, width } = runAt(places, from, to, stage.seam);
  return h('span', { className: 'pu-scenes__ready', ref: line, 'aria-hidden': true, style: { left: `${left}px`, width: `${width}px` } as CSSProperties });
}
