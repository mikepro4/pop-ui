'use client';
// Where a browser has no close watcher, the system's Back reaches a page only as a step of its history. The modal
// sheets of a window share ONE such step, however many are open: it is added when the first opens, and Back closes the
// top sheet (the step is added again while others stay open). When the last one closes another way, the sheet takes
// its step back itself, once every sheet has gone (a sheet opened again in the same moment, as React's strict mode
// does, keeps it). So the page's history is as it was before, but for the forward step a browser always keeps.
const MARK = 'puSheetStep';

type Steps = {
  open: { close(): void }[];
  /** Our step is the one the page stands on. */
  pushed: boolean;
  pending: ReturnType<typeof setTimeout> | null;
  stop: (() => void) | null;
};

const windows = new WeakMap<Window, Steps>();

function stepsOf(w: Window): Steps {
  let s = windows.get(w);
  if (!s) {
    s = { open: [], pushed: false, pending: null, stop: null };
    windows.set(w, s);
  }
  return s;
}

function push(w: Window, s: Steps): void {
  const state = (w.history.state ?? {}) as Record<string, unknown>;
  w.history.pushState({ ...state, [MARK]: true }, '');
  s.pushed = true;
}

/** No sheet open: nothing to hear (a popstate of ours that comes later reaches no one). */
function idle(s: Steps): void {
  if (s.open.length) return;
  s.stop?.();
  s.stop = null;
}

function listen(w: Window, s: Steps): void {
  if (s.stop) return;
  const heard = (event: PopStateEvent): void => {
    if (!s.pushed || (event.state as Record<string, unknown> | null)?.[MARK]) return;
    // Back: the top sheet closes; the others keep a step of their own.
    s.pushed = false;
    s.open.pop()?.close();
    if (s.open.length) push(w, s);
    idle(s);
  };
  w.addEventListener('popstate', heard);
  s.stop = () => w.removeEventListener('popstate', heard);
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
  if (!s.pushed) push(w, s);
  listen(w, s);
  return () => {
    const at = s.open.indexOf(me);
    if (at < 0) return;
    s.open.splice(at, 1);
    idle(s);
    if (s.open.length || !s.pushed || s.pending) return;
    s.pending = setTimeout(() => {
      s.pending = null;
      if (s.open.length || !s.pushed) return;
      s.pushed = false;
      // Our own step back. No sheet is open, so nothing listens: its popstate is the page's alone.
      w.history.back();
    }, 0);
  };
}
