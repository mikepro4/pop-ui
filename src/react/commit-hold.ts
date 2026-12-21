'use client';
// A commit held until the application has applied it. A part sends a commit and is given the value it committed only
// when the application gets round to it: at once for most, a tick, a frame or a store's round trip later for others.
// Until then the part is still given what it had before (the commit's `from`, or one of the gesture's own inputs on
// its way back), and a part that drew and began from what it is given would draw the old value again for that moment
// and begin a second gesture there, so the second commit's `from` would not be the first one's end.
//
// So, after a commit, the part keeps it: what it draws, and where its next gesture begins, is the commit's value for
// as long as the value it is given is still one the application held on its way there (by content: an application may
// hand back copies). The hold ends when the value given is the commit's (caught up), when the value given is anything
// else (a change from outside wins, as everywhere), at the next commit (which holds in its turn), or HOLD_MOST after
// the commit (an application that refuses the commit, or applies nothing: from then on the part draws what it is given,
// once going back, as the timeline does with a committed key). An application that applies at once sees no difference.
import { useEffect, useState } from 'react';

/** The longest a commit is held while the value given has not caught up with it (ms). */
export const HOLD_MOST = 400;

/**
 * Plain data equal by content: numbers and strings by value, arrays and plain objects key by key (a key whose value is
 * undefined counts as missing). Anything else by identity.
 */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const list = b as unknown[];
    return a.length === list.length && a.every((item, i) => sameData(item, list[i]));
  }
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export type CommitHold<T> = {
  /**
   * What the part draws and begins a gesture from, given `given`: the last input of the gesture in hand while one is
   * going on; else the held commit's value while the application has not caught up with it; else `given`. Read it
   * with every value given (each render), so that a value from outside ends the hold when it comes and not only when
   * a gesture begins.
   */
  read(given: T): T;
  /** An input of the gesture in hand: drawn until the gesture ends, and a value given that is one of these is on its
   *  way back, not from outside. */
  input(value: T): void;
  /** The gesture's commit was sent: it is held, with the gesture's start and inputs (and a hold still on before it). */
  keep(commit: { value: T; from: T }): void;
  /** The gesture in hand ended with no commit (a cancel, or it came back where it began): its inputs are no longer
   *  drawn or waited for. A hold already on stays. Every gesture that sent an input ends in `keep` or here. */
  forget(): void;
  /** Ends the hold now (at its bound); a gesture in hand goes on. */
  clear(): void;
  /** A commit is held: the time it is held until, else null. */
  until(): number | null;
  /**
   * What the application may still give on its way to the held commit: its value first, then what it waits for (the
   * commit's from and inputs, and those of a commit held before it). Empty when nothing is held. For a part that reads
   * a value given during its next gesture (Lights): one of these is the application catching up, not a change.
   */
  trail(): readonly T[];
};

type Kept<T> = { value: T; waiting: T[]; until: number };

const performanceNow = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The hold itself, with no React: `same` compares by content (default sameData), `clock` gives milliseconds. */
export function commitHold<T>(options: { same?: (a: T, b: T) => boolean; clock?: () => number; most?: number } = {}): CommitHold<T> {
  const same = options.same ?? (sameData as (a: T, b: T) => boolean);
  const clock = options.clock ?? performanceNow;
  const most = options.most ?? HOLD_MOST;
  let kept: Kept<T> | null = null;
  let live: T[] = [];
  const among = (list: readonly T[], given: T): boolean => {
    // The latest first: a late value is most often one of the last sent.
    for (let i = list.length - 1; i >= 0; i -= 1) if (same(given, list[i] as T)) return true;
    return false;
  };
  return {
    read(given) {
      const k = kept;
      if (k && (clock() >= k.until || same(given, k.value) || !(among(k.waiting, given) || among(live, given)))) kept = null;
      // A gesture in hand is drawn as its last input: a value given meanwhile (its own inputs coming back late, a
      // re-render) never draws it back. Then the commit held, then what is given.
      if (live.length) return live[live.length - 1] as T;
      return kept ? kept.value : given;
    },
    input(value) {
      live.push(value);
    },
    keep(commit) {
      // A hold still on is part of the way there: what it waited for, and its value, are not from outside either.
      const waiting = kept ? [...kept.waiting, kept.value] : [];
      waiting.push(commit.from, ...live);
      live = [];
      kept = { value: commit.value, waiting, until: clock() + most };
    },
    forget() {
      live = [];
    },
    clear() {
      kept = null;
    },
    until: () => kept?.until ?? null,
    trail: () => (kept ? [kept.value, ...kept.waiting] : []),
  };
}

/**
 * A part's hold, kept for its life: at HOLD_MOST after a commit the application has not caught up with, the part is
 * drawn again (so it shows what it is given); unmounting stops the watch. Frames are asked of `view` (the part's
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
        if (!win?.requestAnimationFrame || watch.frame) return;
        watch.win = win;
        watch.frame = win.requestAnimationFrame(check);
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
