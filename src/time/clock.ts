// A small clock that plays a length of time. It draws nothing: whatever shows the time listens to it.
// It ticks by requestAnimationFrame where there is one, and by a 16 ms timer elsewhere (Node, some workers).

import type { Player } from './types.ts';

type Tick = { start(run: () => void): void; stop(): void };

function ticker(): Tick {
  const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (id: number) => void };
  let id: unknown = null;
  if (typeof g.requestAnimationFrame === 'function' && typeof g.cancelAnimationFrame === 'function') {
    const raf = g.requestAnimationFrame.bind(globalThis);
    const caf = g.cancelAnimationFrame.bind(globalThis);
    return {
      start(run) {
        id = raf(run);
      },
      stop() {
        if (id !== null) caf(id as number);
        id = null;
      },
    };
  }
  return {
    start(run) {
      id = setTimeout(run, 16);
    },
    stop() {
      if (id !== null) clearTimeout(id as ReturnType<typeof setTimeout>);
      id = null;
    },
  };
}

const wall = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * A player over `length` seconds. `fps` (default 60) is the frame a pause lands on (a value that is not a positive
 * finite number, such as Infinity, means no frames: a pause keeps the exact moment); `loop` starts again at 0 from the
 * end; `range` is the span that goes round in place of the whole length while it loops; `rate` is the speed (1 is real
 * time, negative plays backwards); `at` is where it starts.
 *
 * With a range, a run begun before it plays up to it and then round in it; one begun at its end or past it begins at
 * its start. Each time round takes whole spans off the run's own start, so a loop of any length never drifts from the
 * wall clock, however often it has gone round.
 *
 * listen() calls its function on every frame while playing, and once on each seek or pause. onStop() is told when
 * playing ends by itself (the end reached without loop) or by pause(), with where it rests.
 */
export function createClock(options: { length: number; fps?: number; loop?: boolean; range?: { from: number; to: number } | null; rate?: number; at?: number }): Player {
  const length = Math.max(0, Number.isFinite(options.length) ? options.length : 0);
  const fps = options.fps === undefined ? 60 : options.fps;
  const frames = Number.isFinite(fps) && fps > 0;
  let loop = options.loop ?? false;
  let rate = options.rate !== undefined && Number.isFinite(options.rate) ? options.rate : 1;
  const within = (t: number): number => Math.min(length, Math.max(0, Number.isFinite(t) ? t : 0));
  /** The span that goes round, its ends in order and inside the length (an end at Infinity is the length's); null for
   *  none, or for one with nothing in it. */
  const spanOf = (range: { from: number; to: number } | null | undefined): { from: number; to: number } | null => {
    if (!range) return null;
    const [from, to] = [Math.min(range.from, range.to), Math.max(range.from, range.to)].map((t) => Math.min(length, Math.max(0, t))) as [number, number];
    // An end that is no number is in no order with the other, and leaves nothing.
    return to > from ? { from, to } : null;
  };
  let range = spanOf(options.range);
  let time = within(options.at ?? 0);
  let playing = false;
  // While playing, the moment is worked out from where and when the run began, so frames that come late never drift.
  let fromTime = 0;
  let fromWall = 0;
  const draws = new Set<(t: number) => void>();
  const stops = new Set<(t: number, why: 'end' | 'pause') => void>();
  const tick = ticker();

  const tell = (): void => {
    for (const draw of [...draws]) draw(time);
  };
  /** Where a run from `t` begins: past the span that goes round (or at its very end) it is that span's start. */
  const enter = (t: number): number => {
    if (!loop || !range) return t;
    if (rate < 0) return t <= range.from ? range.to : t;
    return t >= range.to ? range.from : t;
  };
  const begin = (): void => {
    fromTime = enter(time);
    fromWall = wall();
  };
  /** The run goes on from the moment it is at, under what has just changed. */
  const resume = (): void => {
    time = within(fromTime + ((wall() - fromWall) / 1000) * rate);
    begin();
  };
  const stopped = (why: 'end' | 'pause'): void => {
    playing = false;
    tick.stop();
    for (const stop of [...stops]) stop(time, why);
  };

  const frame = (): void => {
    if (!playing) return;
    let t = fromTime + ((wall() - fromWall) / 1000) * rate;
    let ended = false;
    if (length === 0) {
      t = 0;
      ended = !loop;
    } else if (loop && range) {
      const { from, to } = range;
      if (rate < 0 ? t < from : t >= to) {
        // Round by whole spans, off the run's start and never off the wall: no part of a frame is lost at the seam.
        const span = to - from;
        let round = Math.floor((t - from) / span) * span;
        if (t - round >= to) round += span;
        fromTime -= round;
        t = Math.max(from, t - round);
      }
    } else if (t >= length || t < 0) {
      if (loop) {
        t = ((t % length) + length) % length;
        fromTime = t;
        fromWall = wall();
      } else {
        t = t >= length ? length : 0;
        ended = true;
      }
    }
    time = t;
    tell();
    if (ended) stopped('end');
    else tick.start(frame);
  };

  return {
    get playing() {
      return playing;
    },
    now: () => time,
    listen(draw) {
      draws.add(draw);
      return () => void draws.delete(draw);
    },
    onStop(listener) {
      stops.add(listener);
      return () => void stops.delete(listener);
    },
    play() {
      if (playing) return;
      // Played from its end (or its start, backwards) it begins again.
      if (!loop && rate > 0 && time >= length) time = 0;
      if (!loop && rate < 0 && time <= 0) time = length;
      playing = true;
      begin();
      tick.start(frame);
    },
    pause() {
      if (!playing) return;
      tick.stop();
      if (frames) {
        const frame = Math.round(time * fps);
        // The frame at a range's end is the first it does not play: a pause just before it rests on the last it does.
        const past = loop && range !== null && time < range.to && frame / fps > range.to - 1e-9;
        time = within((past ? frame - 1 : frame) / fps);
      }
      tell();
      stopped('pause');
    },
    seek(t) {
      time = within(t);
      if (playing) begin();
      tell();
    },
    setRate(next) {
      if (!Number.isFinite(next)) return;
      if (playing) time = within(fromTime + ((wall() - fromWall) / 1000) * rate);
      rate = next;
      if (playing) begin();
    },
    setLoop(next) {
      loop = next;
      if (playing && range) resume();
    },
    setRange(next) {
      range = spanOf(next);
      if (playing) resume();
    },
  };
}
