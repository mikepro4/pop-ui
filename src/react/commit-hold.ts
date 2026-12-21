'use client';
// A commit held while the application is silent. A part sends a commit, and some applications apply it only later (a
// store that answers after a tick, a frame or a round trip) and give nothing new meanwhile: the part is still given
// the value it had before the gesture. A part that drew what it is given would draw that old value again for that
// moment, and a second gesture begun in it would begin there, so its commit's `from` would not be the first one's end.
//
// So the hold bridges that silence, and only that. After a commit, if the application gave nothing new through the
// gesture (what it gives now is, by content, what it gave as the gesture began), the part keeps drawing the commit's
// value, and begins its next gesture from it, for as long as the application stays silent. The first different value
// given ends the hold, whatever it is: the commit applied (caught up), or the application's own answer (a clamp, a
// rounding, a refusal that sets another value, a change from outside), and the part draws it. An application that
// gave anything new during the gesture has answered it already and is never held. The hold also ends when `onCommit`
// returns `false` (the application says it did not apply it), and 400 ms after the first commit it is still waiting
// on (an application that never applies, or refuses by staying where it was): then the part is drawn once again
// with what it is given. A chain of gestures in one silence keeps the first commit's time and the latest value.
import { useEffect, useState } from 'react';

/** The longest a commit is held while the application stays silent (ms), counted from the first unanswered commit. */
export const HOLD_MOST = 400;

const plain = (v: object): boolean => {
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * Plain data equal by content: numbers and strings by value, arrays and plain objects key by key (a key whose value is
 * undefined counts as missing). Anything else (a Date, a Map, an instance of a class) by identity.
 */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameData(item, b[i]));
  }
  if (!plain(a) || !plain(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export type CommitHold<T> = {
  /**
   * What the part draws and begins a gesture from, given `given`: the held commit's value while the application is
   * silent, else `given`. Read it with every value given (each render): the first different value ends the hold.
   */
  read(given: T): T;
  /** A commit was sent (call it before `onCommit`): held if the application was silent through the gesture. */
  keep(commit: { value: T; from: T }): void;
  /** What `onCommit` returned: `false` (not applied) ends the hold at once. */
  answer(result: unknown): void;
  /** Ends the hold now. */
  clear(): void;
  /** A commit is held: the time it is held until, else null. */
  until(): number | null;
  /** A commit is held: the value the application has given all along (it is silent while it gives this), else undefined. */
  quiet(): T | undefined;
};

type Kept<T> = { value: T; quiet: T; since: number };

const performanceNow = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The hold itself, with no React: `same` compares by content (default sameData), `clock` gives milliseconds. */
export function commitHold<T>(options: { same?: (a: T, b: T) => boolean; clock?: () => number; most?: number } = {}): CommitHold<T> {
  const same = options.same ?? (sameData as (a: T, b: T) => boolean);
  const clock = options.clock ?? performanceNow;
  const most = options.most ?? HOLD_MOST;
  let kept: Kept<T> | null = null;
  let seen: { value: T } | null = null;
  return {
    read(given) {
      if (kept && (clock() >= kept.since + most || !same(given, kept.quiet))) kept = null;
      seen = { value: given };
      return kept ? kept.value : given;
    },
    keep(commit) {
      // Silent through the gesture: what is given now is what was given as it began (its `from`, or what a hold
      // already on waits on). Anything else given is the application's answer: nothing is held.
      const quiet = kept ? kept.quiet : commit.from;
      if (!seen || !same(seen.value, quiet)) {
        kept = null;
        return;
      }
      kept = { value: commit.value, quiet, since: kept?.since ?? clock() };
    },
    answer(result) {
      if (result === false) kept = null;
    },
    clear() {
      kept = null;
    },
    until: () => (kept ? kept.since + most : null),
    quiet: () => kept?.quiet,
  };
}

/**
 * A part's hold, kept for its life: HOLD_MOST after the first commit it holds, or when `onCommit` returns `false`, the
 * part is drawn again (so it shows what it is given); unmounting stops the watch. Frames are asked of `view` (the part's
 * window; the page's when it has none yet).
 */
export function useCommitHold<T>(view?: () => Window | null | undefined, same?: (a: T, b: T) => boolean): CommitHold<T> {
  const [, redraw] = useState(0);
  const [kit] = useState(() => {
    const hold = commitHold<T>(same ? { same } : {});
    const watch = { frame: 0, win: null as Window | null };
    const stop = (): void => {
      if (watch.frame && watch.win) watch.win.cancelAnimationFrame(watch.frame);
      watch.frame = 0;
    };
    const check = (): void => {
      watch.frame = 0;
      const until = hold.until();
      if (until === null) return;
      if (performanceNow() >= until) {
        hold.clear();
        redraw((n) => n + 1);
        return;
      }
      if (watch.win) watch.frame = watch.win.requestAnimationFrame(check);
    };
    const own: CommitHold<T> = {
      ...hold,
      keep(commit) {
        hold.keep(commit);
        const win = view?.() ?? (typeof window === 'undefined' ? null : window);
        if (hold.until() === null || !win?.requestAnimationFrame || watch.frame) return;
        watch.win = win;
        watch.frame = win.requestAnimationFrame(check);
      },
      answer(result) {
        if (result !== false || hold.until() === null) return;
        hold.clear();
        stop();
        redraw((n) => n + 1);
      },
      clear() {
        hold.clear();
        stop();
      },
    };
    return { own, stop };
  });
  useEffect(() => () => kit.stop(), [kit]);
  return kit.own;
}
