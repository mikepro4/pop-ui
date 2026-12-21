'use client';
// Where a browser has no close watcher, the system's Back reaches a page only as a step of its history. The modal
// sheets of a window share ONE such step while any is open: added when the first opens, marked with this page load's
// own token. Back from it (to the entry it was added on) closes the top sheet, and the step is added again while
// others stay open.
//
// The page's history stays the app's. When the last sheet closes another way, the step is taken back only if it is
// still the current entry, untouched (our token in its state, its address as we left it); if the app has moved on
// (pushed, replaced, followed a link to a #part of the page) nothing is taken back: our token is taken off the entry
// we stand on, if it is there, and the entry is left as the app made it. Only one step back of ours runs at a time.
const MARK = 'puSheetStep';
/** This page load's token. Each step adds a count to it: a step of an earlier load (the page was reloaded with a sheet
 *  open), or an earlier step of ours left behind (the app moved to a #part of the page while it was open), is not the
 *  step we stand on now, and is cleaned off when met. */
const LOAD = Math.random().toString(36).slice(2);
let steps = 0;

type Steps = {
  open: { close(): void }[];
  /** The address our step was added at (the same as the entry under it), while it is in the history. */
  at: string | null;
  /** Our step's own token, and the app's state on the entry as we marked it (to see whether the app has changed it). */
  token: string;
  app: string;
  /** A step back of ours is on its way: its popstate is ours, and no other is started. */
  backing: boolean;
  /** Puts the page's scroll handling back as it was, once our step back has landed. */
  restore: (() => void) | null;
  pending: ReturnType<typeof setTimeout> | null;
  stop: (() => void) | null;
};

const windows = new WeakMap<Window, Steps>();

function stepsOf(w: Window): Steps {
  let s = windows.get(w);
  if (!s) {
    s = { open: [], at: null, token: '', app: '', backing: false, restore: null, pending: null, stop: null };
    windows.set(w, s);
  }
  return s;
}

const stateOf = (w: Window): Record<string, unknown> | null => (w.history.state ?? null) as Record<string, unknown> | null;
const marked = (state: Record<string, unknown> | null): boolean => Boolean(state && MARK in state);
/** The app's part of a state: everything but our mark. */
function appPart(state: Record<string, unknown> | null): string {
  if (!state) return 'null';
  const { [MARK]: _ours, ...rest } = state;
  return JSON.stringify(rest);
}

/** Takes a mark (ours, or an earlier load's) off the entry we stand on, keeping the app's state and address. */
function unmark(w: Window): void {
  const state = stateOf(w);
  if (!marked(state)) return;
  const { [MARK]: _gone, ...rest } = state as Record<string, unknown>;
  w.history.replaceState(Object.keys(rest).length ? rest : null, '', w.location.href);
}

function add(w: Window, s: Steps): void {
  unmark(w);
  steps += 1;
  s.token = `${LOAD}:${steps}`;
  const state = { ...(stateOf(w) ?? {}), [MARK]: s.token };
  w.history.pushState(state, '', w.location.href);
  s.at = w.location.href;
  s.app = appPart(state);
}

function idle(s: Steps): void {
  if (s.open.length || s.backing) return;
  s.stop?.();
  s.stop = null;
}

function listen(w: Window, s: Steps): void {
  if (s.stop) return;
  const heard = (): void => {
    const state = stateOf(w);
    if (s.backing) {
      // Our own step back has landed; a sheet opened meanwhile takes its step now.
      s.backing = false;
      s.restore?.();
      if (s.open.length && s.at === null) add(w, s);
      idle(s);
      return;
    }
    if (state?.[MARK] === s.token) return;
    // An earlier load's mark met on the way is cleaned off; it never stands for a sheet of this load.
    if (marked(state)) unmark(w);
    // Back from our step lands on the entry under it: the same address, without our token. Anything else (a #part of
    // the page, the app's own entries) leaves the sheets open.
    if (s.at === null || w.location.href !== s.at) return;
    s.at = null;
    s.open.pop()?.close();
    if (s.open.length) add(w, s);
    idle(s);
  };
  w.addEventListener('popstate', heard);
  s.stop = () => w.removeEventListener('popstate', heard);
}

/** The last sheet has closed another way: take our step back if it is still the entry we stand on, untouched. */
function release(w: Window, s: Steps): void {
  if (s.open.length || s.at === null) return;
  // Untouched: still our step, at the address we left it, with the app's state as it was when we marked it.
  const state = stateOf(w);
  const untouched = state?.[MARK] === s.token && w.location.href === s.at && appPart(state) === s.app;
  s.at = null;
  if (!untouched) {
    unmark(w);
    idle(s);
    return;
  }
  s.backing = true;
  listen(w, s);
  // Going back to the entry under our step must not move the page: it stays where the app left it.
  const kept = w.history.scrollRestoration;
  const x = w.scrollX;
  const y = w.scrollY;
  w.history.scrollRestoration = 'manual';
  s.restore = () => {
    s.restore = null;
    w.history.scrollRestoration = kept;
    if (w.scrollX !== x || w.scrollY !== y) w.scrollTo(x, y);
  };
  w.history.back();
  // A browser that never answers with a popstate does not keep us waiting.
  setTimeout(() => {
    s.restore?.();
    if (!s.backing) return;
    s.backing = false;
    idle(s);
  }, 1000);
}

/** Lets the system's Back close a modal sheet (`close`) while it is open. Returns the way to let go. */
export function holdBackStep(w: Window, close: () => void): () => void {
  if (!w.history?.pushState) return () => {};
  const s = stepsOf(w);
  const me = { close };
  s.open.push(me);
  if (s.pending) {
    clearTimeout(s.pending);
    s.pending = null;
  }
  if (s.at === null && !s.backing) add(w, s);
  listen(w, s);
  return () => {
    const at = s.open.indexOf(me);
    if (at < 0) return;
    s.open.splice(at, 1);
    idle(s);
    if (s.open.length || s.pending) return;
    // Once this tick is over: a sheet opened again at once (React's strict mode) keeps the step.
    s.pending = setTimeout(() => {
      s.pending = null;
      release(w, s);
    }, 0);
  };
}

/** Whether the window's sheets listen for Back now (for tests: never while no sheet is open). */
export function listeningForBack(w: Window): boolean {
  return Boolean(windows.get(w)?.stop);
}
