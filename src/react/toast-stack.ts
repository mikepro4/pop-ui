'use client';
// What a Toaster holds: the lines shown, the oldest first, and the time each has left. Neither React nor a page is in it.
//
//   - One act, one line. A line with the id of one shown takes its place, its time over again. So does the same line said
//     again when there is nothing on it to press ("Copied", ten times); a line with an Undo is of its own act, and only
//     the same undo is the same act.
//   - Three at most. The oldest leaves as a fourth comes; one that stays until it is closed gives way last.
//   - Time stands still while something is on the stack (a pointer, a press, the keyboard) and while the page is hidden,
//     and a line has 1.5 s at least as it goes on. While something is on it nothing comes into it either, so that nothing
//     moves under a pointer: what is said meanwhile comes after, the last three of it.
import { newsOf } from './undo-step.ts';

export type ToastTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info';

export type ToastOptions = {
  /** What happened, in a few words: "Layer deleted". One line. */
  title: string;
  tone?: ToastTone;
  /** ms. Default 5000, or 8000 with an action or undo, and for a failure. 0 stays until closed. */
  duration?: number;
  /**
   * Puts that very act back: draws Undo and lets ⌘ Z do the same while the toast shows. Answer `false` when it can no
   * longer be done, and the toast says so. With useHistory give what `record` or `push` gave back; `history.undo` itself
   * would undo whatever came last.
   */
  undo?: () => void;
  /** One other action, instead of undo. */
  action?: { label: string; run(): void };
  /** Work goes on ("Exporting"): a spinner in place of the icon, and it stays until its result comes under the same id. */
  loading?: boolean;
  /** A toast with the id of one shown replaces it. */
  id?: string;
};

export type Toasts = {
  /** Shows a toast and gives its id. */
  show(options: ToastOptions | string): string;
  /** Closes the toast of that id; with none, every one. */
  dismiss(id?: string): void;
};

export type ToastLine = {
  readonly key: number;
  readonly id: string;
  options: ToastOptions;
  /** ms left; Infinity for one that stays until it is closed. */
  left: number;
  /** How many lines stand under it, nearer the edge. */
  place: number;
  /** How many times it has been said: shown, then written over or said again. */
  said: number;
  /** When it is taken away, once it has closed. */
  gone: number | null;
  /** What is on it has been pressed. */
  spent: boolean;
  /** The modal surfaces open as it was shown: over a newer one, ⌘ Z is not its own. */
  under: readonly unknown[];
};

/** What holds the stack: a pointer resting on it, a press on it, the keyboard in it; or the page is out of sight. */
export type Hold = 'pointer' | 'press' | 'keyboard' | 'away';

export type ToastStack = Toasts & {
  lines(): readonly ToastLine[];
  subscribe(heard: () => void): () => void;
  /** Goes up at every change of what is drawn. */
  version(): number;
  hold(why: Hold, on: boolean): void;
  /** Whether a pointer, a press or the keyboard is on it. */
  held(): boolean;
  close(line: ToastLine): void;
  /** Runs its undo or its action, once, and closes it. False when the act can no longer be undone: the line stays. */
  press(line: ToastLine): boolean;
  /** The line whose act ⌘ Z undoes: the last one said with an undo, shown or still waiting. */
  undoable(): ToastLine | undefined;
  /** When what stands under a pointer last changed. */
  movedAt(): number;
  moved(): void;
  /** The clock runs while the Toaster is there. Gives back the way to stop it. */
  run(): () => void;
};

export const MOST = 3;
/** A toast's time, and one's with something to press or a failure (ms); and the least it has after it was held. */
const SHORT_MS = 5000;
const LONG_MS = 8000;
const LEAST_MS = 1500;
/** The longest a timer can wait. */
const TIMER_MOST = 2 ** 31 - 1;

const timeOf = ({ duration, undo, action, tone, loading }: ToastOptions): number => {
  const ms = duration ?? (loading ? 0 : undo || action || tone === 'danger' ? LONG_MS : SHORT_MS);
  return ms > 0 ? ms : Infinity;
};

/** Whether `b` says again what `a` says: the same act, or the same words with nothing to press. */
const again = (a: ToastOptions, b: ToastOptions): boolean =>
  b.undo ? a.undo === b.undo : !a.undo && !a.action && !b.action && a.id === undefined && a.title === b.title && a.tone === b.tone && !a.loading === !b.loading;

/** `linger`: how long a closing line stays drawn (ms). `modals`: the modal surfaces open now. */
export function toastStack(linger: () => number, modals: () => readonly unknown[]): ToastStack {
  let drawn: readonly ToastLine[] = [];
  let waiting: ToastLine[] = [];
  const holds = new Set<Hold>();
  const heard = new Set<() => void>();
  const unwatch = new WeakMap<ToastLine, () => void>();
  let version = 0;
  let made = 0;
  let running = false;
  let since = 0;
  let moved = 0;
  let clock: ReturnType<typeof setTimeout> | undefined;

  const open = (): ToastLine[] => drawn.filter((line) => line.gone === null);
  const held = (): boolean => holds.size > (holds.has('away') ? 1 : 0);

  const changed = (): void => {
    const up = open();
    up.forEach((line, i) => (line.place = up.length - 1 - i));
    drawn = drawn.slice();
    version += 1;
    for (const listener of [...heard]) listener();
    wind();
  };

  /** Takes what has passed off the time of every line. */
  const count = (): void => {
    const at = Date.now();
    if (holds.size === 0) for (const line of open()) line.left -= at - since;
    since = at;
  };

  /** Sets the one timer for what comes next: a line's time is up, or one that has closed is taken away. */
  const wind = (): void => {
    clearTimeout(clock);
    if (!running) return;
    const at = Date.now();
    const next = Math.min(...drawn.map((line) => (line.gone !== null ? line.gone - at : holds.size ? Infinity : line.left)));
    if (next < Infinity) clock = setTimeout(turn, Math.min(Math.max(next, 0), TIMER_MOST));
  };
  const turn = (): void => {
    count();
    drawn = drawn.filter((line) => line.gone === null || line.gone > since);
    for (const line of open()) if (line.left <= 0) shut(line);
    changed();
  };

  const forget = (line: ToastLine): void => {
    unwatch.get(line)?.();
    unwatch.delete(line);
  };
  const shut = (line: ToastLine): void => {
    forget(line);
    line.gone = Date.now() + linger();
    moved = Date.now();
    // What was under the pointer is not there now: a move over another line holds the stack again.
    if (holds.delete('pointer')) release();
  };
  const close = (line: ToastLine): void => {
    if (waiting.includes(line)) {
      forget(line);
      waiting = waiting.filter((other) => other !== line);
    } else if (line.gone === null) {
      count();
      shut(line);
      changed();
    }
  };

  /** Which of these gives way to one more: the oldest, those that stay until they are closed last. */
  const eldest = (lines: readonly ToastLine[]): ToastLine => lines.find((line) => line.left < Infinity) ?? lines[0]!;

  const add = (line: ToastLine): void => {
    const up = open();
    drawn = [...drawn, line];
    moved = Date.now();
    if (up.length < MOST) return;
    // One is seen to leave for another; in a rush of them the ones before it are gone at once.
    drawn = drawn.filter((other) => other.gone === null || other.place < MOST);
    const out = eldest(up);
    shut(out);
    out.place = MOST;
  };

  /** The hold is over: every line has time to be read, and what was said meanwhile comes in. */
  const release = (): void => {
    if (holds.size === 0) for (const line of open()) line.left = Math.max(line.left, LEAST_MS);
    if (held()) return;
    const next = waiting;
    waiting = [];
    next.forEach(add);
  };

  const press = (line: ToastLine): boolean => {
    const { options } = line;
    if (line.spent || line.gone !== null) return true;
    line.spent = true;
    let refused = false;
    try {
      if (options.undo) refused = (options.undo as () => unknown)() === false;
      else options.action?.run();
    } finally {
      if (refused) line.spent = false;
      // What it ran may have written the answer over it ("The layer is back"): that stays.
      else if (line.options === options) close(line);
    }
    return !refused;
  };

  return {
    show(given) {
      const options: ToastOptions = typeof given === 'string' ? { title: given } : given;
      const up = open();
      let line = [...up, ...waiting].find((other) => (options.id === undefined ? again(other.options, options) : other.id === options.id));
      count();
      if (line) {
        if (line.options.title !== options.title || options.undo || options.action) moved = Date.now();
        Object.assign(line, { options, said: line.said + 1, spent: false, under: modals() });
        forget(line);
      } else {
        made += 1;
        line = { key: made, id: options.id ?? `toast-${made}`, options, left: 0, place: 0, said: 1, gone: null, spent: false, under: modals() };
        if (held()) {
          waiting.push(line);
          if (waiting.length > MOST) close(eldest(waiting.slice(0, MOST)));
        } else add(line);
      }
      line.left = timeOf(options);
      // Its act undone some other way (the application's own Undo button, a menu): there is nothing left for it to say.
      const mine = line;
      const stop = options.undo && newsOf.get(options.undo)?.undone(() => close(mine));
      if (stop) unwatch.set(line, stop);
      changed();
      return line.id;
    },
    dismiss(id) {
      for (const line of [...open(), ...waiting]) if (id === undefined || line.id === id) close(line);
    },
    lines: () => drawn,
    subscribe(listener) {
      heard.add(listener);
      return () => void heard.delete(listener);
    },
    version: () => version,
    hold(why, on) {
      if (holds.has(why) === on) return;
      count();
      if (on) holds.add(why);
      else holds.delete(why);
      if (on) return wind();
      release();
      changed();
    },
    held,
    close,
    press,
    undoable: () => [...open(), ...waiting].findLast((line) => line.options.undo && !line.spent),
    movedAt: () => moved,
    moved: () => void (moved = Date.now()),
    run() {
      running = true;
      since = Date.now();
      wind();
      return () => {
        running = false;
        clearTimeout(clock);
      };
    },
  };
}
