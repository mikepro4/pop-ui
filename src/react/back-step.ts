'use client';
// Where a browser has no close watcher, the system's Back reaches a page only as a step of its history. The modal
// sheets of a window share ONE such step while any is open: added when the first opens, marked with this page load's
// own token. Back from it (to the entry it was added on) closes the top sheet, and the step is added again while
// others stay open.
//
// The page's history stays the app's. When the last sheet closes another way, the step is taken back only when it is
// sure the app has left it alone: still the current entry, at the address we left it, holding the very state object
// the browser handed back when the step was added (a browser hands back the same object until the state is set
// again), or, after a trip away and back (which hands back a new copy), a copy of it equal in plain data. What cannot
// be told counts as touched: then nothing is taken back, our token is taken off the entry we stand on, if it is there,
// and the entry is left as the app made it. Only one step back of ours runs at a time.
//
// Back onto the entry under our step (ours, or the system's Back from it), the page is kept where it stands, after the
// browser has put back that entry's old scroll: an app that scrolls in its own popstate handler then is overridden by
// this, which comes last (see keepScroll).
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
  /** Our step's own token, and its state as the browser handed it back once the step was added. */
  token: string;
  kept: unknown;
  /** A step back of ours is on its way: its popstate is ours, and no other is started. */
  backing: boolean;
  /** Where the page stood when our step back began. */
  scroll: { x: number; y: number } | null;
  /** Gives up waiting for the popstate of our step back. */
  late: ReturnType<typeof setTimeout> | null;
  /** The root's inline scroll-behavior as it was, while ours stands in for it; and which put-back may restore it. */
  style: { value: string; priority: string; attribute: boolean } | null;
  turn: number;
  pending: ReturnType<typeof setTimeout> | null;
  stop: (() => void) | null;
};

const windows = new WeakMap<Window, Steps>();

function stepsOf(w: Window): Steps {
  let s = windows.get(w);
  if (!s) {
    s = { open: [], at: null, token: '', kept: null, backing: false, scroll: null, late: null, style: null, turn: 0, pending: null, stop: null };
    windows.set(w, s);
  }
  return s;
}

// A state can hold anything a structured clone can: a primitive, a BigInt, a Map, a cycle. What reads it here never
// throws on it and never serialises it.
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const marked = (state: unknown): boolean => isObject(state) && MARK in state;
const markOf = (state: unknown): unknown => (marked(state) ? (state as Record<string, unknown>)[MARK] : undefined);

/** A plain object or an array, as a structured clone hands back: its own properties are all it holds. */
function plain(value: object): boolean {
  if (Array.isArray(value)) return true;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/** Whether a state of our step is the one we kept: the very same object (a browser hands back the same object until
 *  the state is set again), or one holding the same plain data (objects, arrays, primitives), our mark aside, as the
 *  new copy handed back after a trip away and back does. Anything else (a Map, a Set or a Date not the same object, a
 *  cycle, a state too large or too deep to go through) cannot be told the same here, and counts as changed. */
function alike(a: unknown, b: unknown): boolean {
  let budget = 10_000;
  const same = (x: unknown, y: unknown, depth: number): boolean => {
    if (Object.is(x, y)) return true;
    if (!isObject(x) || !isObject(y) || depth > 64 || --budget < 0) return false;
    if (!plain(x) || !plain(y) || Array.isArray(x) !== Array.isArray(y)) return false;
    if (Array.isArray(x) && x.length !== (y as unknown as unknown[]).length) return false;
    const keys = Object.keys(x).filter((k) => depth > 0 || k !== MARK);
    if (keys.length !== Object.keys(y).filter((k) => depth > 0 || k !== MARK).length) return false;
    return keys.every((k) => Object.hasOwn(y, k) && same(x[k], y[k], depth + 1));
  };
  try {
    return same(a, b, 0);
  } catch {
    return false;
  }
}

/** Sets the entry's state with our mark (`token`), or without it (`undefined`), by pushState or replaceState, the app's
 *  part kept as it is, a cycle back to the state itself too: on a plain object or an array the mark is put on (or
 *  taken off) the very object the browser handed back, for the browser to copy, and that object is left as it was
 *  again at once. Anything else is spread into a new object, as a mark on it would not be copied. Says whether the
 *  browser took it. */
function write(w: Window, token: string | undefined, push: boolean): boolean {
  const state: unknown = w.history.state;
  const url = w.location.href;
  const set = (value: unknown): void => (push ? w.history.pushState(value, '', url) : w.history.replaceState(value, '', url));
  // An app's state that was nothing is nothing again once our mark is off.
  const app = (value: Record<string, unknown>): unknown => (token === undefined && !Array.isArray(value) && !Object.keys(value).length ? null : value);
  try {
    if (isObject(state) && plain(state) && Object.isExtensible(state)) {
      const had = Object.hasOwn(state, MARK);
      const was = state[MARK];
      if (token === undefined) delete state[MARK];
      else state[MARK] = token;
      try {
        set(app(state));
      } finally {
        if (had) state[MARK] = was;
        else delete state[MARK];
      }
    } else {
      const { [MARK]: _old, ...rest } = { ...(state ?? {}) } as Record<string, unknown>;
      set(token === undefined ? app(rest) : { ...rest, [MARK]: token });
    }
    return true;
  } catch {
    return false; // refused (a browser limits how often a page may set its history)
  }
}

/** Takes a mark (ours, or an earlier load's) off the entry we stand on, keeping the app's state and address. If the
 *  browser refuses, the mark stays, and is cleaned when met. */
function unmark(w: Window): void {
  if (marked(w.history.state)) write(w, undefined, false);
}

function add(w: Window, s: Steps): void {
  unmark(w);
  steps += 1;
  const token = `${LOAD}:${steps}`;
  if (!write(w, token, true)) return; // no step this time: Esc and the scrim still close the sheets
  s.token = token;
  s.at = w.location.href;
  s.kept = w.history.state;
}

/** Sure that the app has left our step alone since it was added. */
function untouched(w: Window, s: Steps): boolean {
  const state: unknown = w.history.state;
  if (w.location.href !== s.at || markOf(state) !== s.token) return false;
  return alike(state, s.kept);
}

/** Back onto the entry under our step, a browser puts back the scroll that entry had when the step was added, if that
 *  entry's scrollRestoration is 'auto'. It does so after the popstate (and Chrome has decided to before it: 'manual'
 *  set in the handler does not stop it). Setting 'manual' on that entry before our step is added would, but it would
 *  stay on the entry whenever the app moves on while a sheet is open; so scrollRestoration is never written here, and
 *  the page is put back where it stood instead: once the event's task is over (a timeout; in Chrome it comes before
 *  the next frame sends its scroll event, so none tells of the old place) and in the next frame, before it is painted
 *  (should the timeout come later). The window's own scroll: the one a step of history restores. */
function keepScroll(w: Window, s: Steps, x: number, y: number): void {
  if (w.history.scrollRestoration === 'manual') return; // the browser restores nothing: a move now is the app's
  instant(w, s);
  const mend = (): void => {
    if (w.scrollX !== x || w.scrollY !== y) w.scrollTo({ left: x, top: y, behavior: 'instant' });
  };
  setTimeout(mend, 0);
  w.requestAnimationFrame?.(mend);
}

/** On a page whose root scrolls smoothly (`scroll-behavior: smooth` on html: the window's scroll follows html's, not
 *  body's), the browser's put-back glides to the old place over many frames and nothing put back in between holds. It
 *  reads the behavior when it starts, after the popstate: so for the two frames that follow, the root's inline
 *  scroll-behavior is 'auto' (important), and the put-back is a jump that keepScroll undoes before it is painted.
 *  Then the inline value is put back exactly as it was (most often none: the smoothness is the stylesheet's), unless
 *  the application wrote one of its own meanwhile, which is left as it wrote it. An app that reads html's computed
 *  scroll-behavior in those two frames finds 'auto', and a smooth scroll it starts then is a jump. */
function instant(w: Window, s: Steps): void {
  const root = w.document.documentElement;
  if (!s.style) {
    if (w.getComputedStyle(root).scrollBehavior !== 'smooth') return;
    s.style = { value: root.style.getPropertyValue('scroll-behavior'), priority: root.style.getPropertyPriority('scroll-behavior'), attribute: root.hasAttribute('style') };
    root.style.setProperty('scroll-behavior', 'auto', 'important');
  }
  // A second step back within the two frames keeps ours a little longer; only the last put-back restores.
  const turn = (s.turn += 1);
  // Only while the inline value is still ours: one the application wrote in those frames is its own, and stays.
  const restore = (): void => {
    if (s.turn !== turn || !s.style) return;
    const ours = root.style.getPropertyValue('scroll-behavior') === 'auto' && root.style.getPropertyPriority('scroll-behavior') === 'important';
    if (ours) {
      if (s.style.value) root.style.setProperty('scroll-behavior', s.style.value, s.style.priority);
      else root.style.removeProperty('scroll-behavior');
      if (!s.style.attribute && !root.style.length) root.removeAttribute('style');
    }
    s.style = null;
  };
  w.requestAnimationFrame?.(() => w.requestAnimationFrame?.(restore));
  setTimeout(restore, 1000); // a page not drawn (hidden) runs no frames
}

function idle(s: Steps): void {
  if (s.open.length || s.backing) return;
  s.stop?.();
  s.stop = null;
}

/** Our step back is over (its popstate came, or never did): a sheet opened meanwhile takes its step now. */
function landed(w: Window, s: Steps): void {
  s.backing = false;
  s.scroll = null;
  if (s.late) clearTimeout(s.late);
  s.late = null;
  if (s.open.length && s.at === null) add(w, s);
  idle(s);
}

function listen(w: Window, s: Steps): void {
  if (s.stop) return;
  const heard = (): void => {
    if (s.backing) {
      if (s.scroll) keepScroll(w, s, s.scroll.x, s.scroll.y);
      landed(w, s);
      return;
    }
    const state: unknown = w.history.state;
    if (markOf(state) === s.token) return;
    // An earlier load's mark met on the way is cleaned off; it never stands for a sheet of this load.
    if (marked(state)) unmark(w);
    // Back from our step lands on the entry under it: the same address, without our token. Anything else (a #part of
    // the page, the app's own entries) leaves the sheets open.
    if (s.at === null || w.location.href !== s.at) return;
    s.at = null;
    keepScroll(w, s, w.scrollX, w.scrollY);
    s.open.pop()?.close();
    if (s.open.length) add(w, s);
    idle(s);
  };
  w.addEventListener('popstate', heard);
  s.stop = () => w.removeEventListener('popstate', heard);
}

/** The last sheet has closed another way: take our step back if the app has surely left it alone. */
function release(w: Window, s: Steps): void {
  if (s.open.length || s.at === null) return;
  const sure = untouched(w, s);
  s.at = null;
  if (!sure) {
    unmark(w);
    idle(s);
    return;
  }
  s.backing = true;
  s.scroll = { x: w.scrollX, y: w.scrollY };
  listen(w, s);
  w.history.back();
  // A browser that never answers with a popstate does not keep us waiting.
  s.late = setTimeout(() => {
    s.late = null;
    if (s.backing) landed(w, s);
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

/** Hears the system's Back once, for what is open over the page: by a close watcher where the browser has one, else by that step.
 *  Returns the way to let go. */
export function hearBack(w: Window, back: () => void): () => void {
  const Watcher = (w as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
  if (!Watcher) return holdBackStep(w, back);
  const watcher = new Watcher();
  watcher.onclose = back;
  return () => watcher.destroy();
}

/** Whether the window's sheets listen for Back now (for tests: never while no sheet is open). */
export function listeningForBack(w: Window): boolean {
  return Boolean(windows.get(w)?.stop);
}
