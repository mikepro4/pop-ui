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
/** This page load's token: a step marked by an earlier load (the page was reloaded with a sheet open) is not ours. */
const LOAD = Math.random().toString(36).slice(2);

type Steps = {
  open: { close(): void }[];
  /** The address our step was added at (the same as the entry under it), while it is in the history. */
  at: string | null;
  /** A step back of ours is on its way: its popstate is ours, and no other is started. */
  backing: boolean;
  pending: ReturnType<typeof setTimeout> | null;
  stop: (() => void) | null;
};

const windows = new WeakMap<Window, Steps>();

function stepsOf(w: Window): Steps {
  let s = windows.get(w);
  if (!s) {
    s = { open: [], at: null, backing: false, pending: null, stop: null };
    windows.set(w, s);
  }
  return s;
}

const stateOf = (w: Window): Record<string, unknown> | null => (w.history.state ?? null) as Record<string, unknown> | null;
const marked = (state: Record<string, unknown> | null): boolean => Boolean(state && MARK in state);
const ours = (state: Record<string, unknown> | null): boolean => state?.[MARK] === LOAD;

/** Takes a mark (ours, or an earlier load's) off the entry we stand on, keeping the app's state and address. */
function unmark(w: Window): void {
  const state = stateOf(w);
  if (!marked(state)) return;
  const { [MARK]: _gone, ...rest } = state as Record<string, unknown>;
  w.history.replaceState(Object.keys(rest).length ? rest : null, '', w.location.href);
}

function add(w: Window, s: Steps): void {
  unmark(w);
  w.history.pushState({ ...(stateOf(w) ?? {}), [MARK]: LOAD }, '', w.location.href);
  s.at = w.location.href;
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
      if (s.open.length && s.at === null) add(w, s);
      idle(s);
      return;
    }
    if (ours(state)) return;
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
  const untouched = ours(stateOf(w)) && w.location.href === s.at;
  s.at = null;
  if (!untouched || s.backing) {
    unmark(w);
    idle(s);
    return;
  }
  s.backing = true;
  listen(w, s);
  w.history.back();
  // A browser that never answers with a popstate does not keep us waiting.
  setTimeout(() => {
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
