'use client';
// Holding a commit for a store that applies it late: opt-in, by <HoldCommits> round the parts.
//
// By default a part follows what it is given, at once, as ever. A store that applies a commit later than the next
// frame (after a tick, a frame or a round trip) and gives nothing new meanwhile is still giving the value from before
// the gesture: the part draws that old value for the moment, and a second gesture begun in it begins there, so its
// commit's `from` is not the first one's end. An application with such a store wraps its parts in <HoldCommits>.
//
// Inside it, after a commit a part keeps drawing the commit's value, and begins its next gesture from it, only while
// the application is silent: it gives what it gave as the gesture began, or the value of an earlier commit of the
// same chain (catching up, in order). The value of the latest commit ends the hold (caught up), and so does anything
// else (an answer: a clamp, a rounding, another value, a change from outside). `onCommit` returning `false` ends it at
// once, and so does the bound: `ms` (400) after the first commit still unanswered, the part draws what it is given. An
// answer that leaves the value as it was (a limit already reached, a rounding back, a refusal by staying) cannot be
// told from silence: return `false` from `onCommit` for it.
//
// A gesture begun from a held commit is cancelled back to what the application holds, never to the held value it has
// not accepted. That is decided as the gesture begins (`start`): the value the application gives at that moment; if
// the held commit then lands while the gesture goes on (even past the bound), that commit. Nothing else the
// application gives meanwhile changes it: once a gesture runs, a value given may answer its own inputs (an echo, a
// clamp of them), and the hold cannot tell that from an answer to the earlier commit. The bound or a `false` answer
// changes nothing of it either: the application still holds what it gave.
import { createContext, createElement, useContext, useEffect, useRef, useState, type JSX, type ReactNode } from 'react';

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
  /** Inside <HoldCommits>: the hold is on for this part. Outside, false, and every other member does nothing. */
  inside: boolean;
  /** The longest a silent application is waited for (ms): what <HoldCommits> was given, HOLD_MOST outside it. */
  most: number;
  /**
   * What the part draws and begins a gesture from, given `given`: the latest held commit's value while the application
   * is silent, else `given`. Read it with every value given (each render).
   */
  read(given: T): T;
  /** A commit was sent (call it before `onCommit`): held if the application was silent through the gesture. */
  keep(commit: { value: T; from: T }): void;
  /** What `onCommit` returned: `false` (not applied) ends the hold at once. */
  answer(result: unknown): void;
  /**
   * A gesture begins from `from` (what `read` gave): the value its cancel will hand back, as a function to call when
   * it is cancelled. `from` itself when no commit is held. While one is held, what the application gives now, or that
   * commit once it lands: never the held value before the application has taken it, and never a value the application
   * gave while the gesture ran (an answer to its own inputs, as likely as to the commit), however late the cancel.
   */
  start(from: T): () => T;
  /** Ends the hold now. */
  clear(): void;
  /** A commit is held: the time it is held until, else null. */
  until(): number | null;
  /** While a commit is held: what the application may give and still be silent (what it gave as the chain began, and
   *  the earlier commits of the chain, catching up). Empty when nothing is held. */
  behind(): readonly T[];
};

/** A held chain: what was given as it began, the values of its commits in order (the last is drawn), its first time,
 *  and what the gestures begun from it will hand back if cancelled. */
type Kept<T> = { quiet: T; values: T[]; since: number; begun: Begun<T>[] };
/** A gesture begun from a held commit: what its cancel hands back, and whether that commit has landed since. */
type Begun<T> = { back: T; landed: boolean };

const performanceNow = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The hold itself, with no React: `same` compares by content (default sameData), `clock` gives milliseconds. */
export function commitHold<T>(options: { same?: (a: T, b: T) => boolean; clock?: () => number; most?: number } = {}): CommitHold<T> {
  const same = options.same ?? (sameData as (a: T, b: T) => boolean);
  const clock = options.clock ?? performanceNow;
  const most = options.most ?? HOLD_MOST;
  let kept: Kept<T> | null = null;
  let seen: { value: T } | null = null;
  const latest = (k: Kept<T>): T => k.values[k.values.length - 1] as T;
  /** Silent: what is given is what was given as the chain began, or an earlier commit of it landing. */
  const silent = (k: Kept<T>, given: T): boolean => same(given, k.quiet) || k.values.slice(0, -1).some((v) => same(given, v));
  const on = (): Kept<T> | null => (kept && clock() < kept.since + most ? kept : null);
  /** The chain is over. With `landed` (its latest commit given) the gestures begun from it hand that back; without
   *  (another value, the bound, a `false`), what was given as each began. */
  const end = (landed?: { value: T }): void => {
    if (kept && landed) for (const b of kept.begun) Object.assign(b, { back: landed.value, landed: true });
    kept = null;
  };
  return {
    inside: true,
    most,
    read(given) {
      const k = on();
      if (!k) end();
      else if (same(given, latest(k))) end({ value: given });
      else if (!silent(k, given)) end();
      seen = { value: given };
      return kept ? latest(kept) : given;
    },
    keep(commit) {
      const k = on();
      // Silent through the gesture: what is given now is what was given as it began (its `from`, or, with a chain
      // held, what the chain began with or an earlier commit of it). Anything else is the application's answer.
      if (!seen || !(k ? silent(k, seen.value) : same(seen.value, commit.from))) {
        end();
        return;
      }
      kept = k ? { ...k, values: [...k.values, commit.value] } : { quiet: seen.value, values: [commit.value], since: clock(), begun: [] };
    },
    answer(result) {
      if (result === false) end();
    },
    start(from) {
      const k = on();
      if (!k || !seen) return () => from;
      const begun: Begun<T> = { back: seen.value, landed: false };
      k.begun.push(begun);
      // Unanswered when the hold ended (the bound): the commit it began from may still land later, and then it is
      // the application's value.
      return () => (!begun.landed && seen && same(seen.value, from) ? from : begun.back);
    },
    clear() {
      end();
    },
    until: () => (kept ? kept.since + most : null),
    behind: () => (kept ? [kept.quiet, ...kept.values.slice(0, -1)] : []),
  };
}

/** No hold (outside <HoldCommits>): a part follows what it is given. Nothing is kept, compared or timed. */
const NONE: CommitHold<never> = {
  inside: false,
  most: HOLD_MOST,
  read: (given) => given,
  keep: () => {},
  answer: () => {},
  start: (from) => () => from,
  clear: () => {},
  until: () => null,
  behind: () => [],
};

const HoldContext = createContext<{ ms: number } | null>(null);

export type HoldCommitsProps = {
  /** The longest a commit is held while your store is silent, from the first one it has not answered. Default 400. */
  ms?: number;
  children?: ReactNode;
};

/**
 * Wrap the parts whose store applies a commit later than the next frame (after a tick, a round trip). Without it a
 * part follows what you give it at once: a quick second gesture would begin from the old value, and the control would
 * go back until the commit lands. Inside it, a part keeps drawing its commit, and begins its next gesture from it,
 * while you give nothing new, for up to `ms`. Give anything else and that is drawn. An answer that leaves your value
 * as it was (a limit you were already at, a rounding back, a refusal) looks like silence: return `false` from
 * `onCommit` for it. A store that echoes inputs late is drawn as it answers, inside or out.
 *
 * A store later than `ms` is drawn as it gives: at the bound the part goes back to what you still give (the value
 * from before), then forward as each commit lands (after two quick gestures, through the first to the second). A
 * gesture begun from a held commit and cancelled hands back what you gave as it began, or the commit once it has
 * landed: never a value you have not accepted, however late the cancel.
 */
export function HoldCommits(props: HoldCommitsProps): JSX.Element {
  const ms = props.ms ?? HOLD_MOST;
  const [value, setValue] = useState(() => ({ ms }));
  if (value.ms !== ms) setValue({ ms });
  return createElement(HoldContext.Provider, { value }, props.children);
}

/**
 * A part's hold, for its life. Outside <HoldCommits> it is NONE: `read` gives what it is given, and nothing else runs.
 * Inside, the part is drawn again at the bound, or when `onCommit` returns `false`; unmounting stops the watch. Frames
 * are asked of `view` (the part's window; the page's when it has none yet).
 */
export function useCommitHold<T>(view?: () => Window | null | undefined, same?: (a: T, b: T) => boolean): CommitHold<T> {
  const held = useContext(HoldContext);
  const [, redraw] = useState(0);
  const kit = useRef<{ own: CommitHold<T>; stop(): void; ms: number } | null>(null);
  useEffect(() => () => kit.current?.stop(), []);
  if (!held) return NONE as CommitHold<T>;
  if (!kit.current || kit.current.ms !== held.ms) kit.current = makeHold<T>(held.ms, view, same, () => redraw((n) => n + 1));
  return kit.current.own;
}

function makeHold<T>(ms: number, view: (() => Window | null | undefined) | undefined, same: ((a: T, b: T) => boolean) | undefined, redraw: () => void) {
  const hold = commitHold<T>({ most: ms, ...(same ? { same } : {}) });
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
      redraw();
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
      redraw();
    },
    clear() {
      hold.clear();
      stop();
    },
  };
  return { own, stop, ms };
}
