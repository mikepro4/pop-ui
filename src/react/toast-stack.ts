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
//   - A line goes once its act is undone. While an undo is waited for it stays as it is; one that undid nothing keeps its
//     line, which says why: others stand over it (and it may be pressed again), or it can no longer be undone.
import { newsOf, steps } from './undo-step.ts';

export type ToastTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info';

export type ToastOptions = {
  /** What happened, in a few words: "Layer deleted". One line. */
  title: string;
  /** Draft, and may still change. A second, quieter line under it: what follows from it, or where to find it. Said with it. */
  text?: string;
  tone?: ToastTone;
  /** ms. Default 5000, or 8000 with an action or undo, and for a failure. 0 stays until closed. */
  duration?: number;
  /**
   * Puts that very act back: draws Undo and lets ⌘ Z do the same while the toast shows. One that takes time gives back a
   * promise, and the toast waits for it. `false`, at once or in the end, or an error: it can no longer be done, and the
   * toast says so. With useHistory give what `record` or `push` gave back; `history.undo` itself would undo whatever came
   * last. What a server has to hear goes in the step's own undo and redo: told here alone, it never hears of a ⌘ Z pressed
   * after a later change, or once the toast has left.
   */
  undo?: () => unknown;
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
  /** ms left; Infinity for one that stays until it is closed, or while its undo is waited for. */
  left: number;
  /** How many lines stand under it, nearer the edge. */
  place: number;
  /** When it came, or moved, or something else came to be pressed on it. */
  moved: number;
  /** How many times it has been said: shown, then written over or said again. */
  said: number;
  /** The how many-th of all that was shown or written over: the last act's is the highest, wherever its line stands. */
  nth: number;
  /** What its undo came to, where that is not done: it is waited for; the later changes go first; it can no longer be. */
  answer: 'waited' | 'later' | 'never' | null;
  /** While its undo is waited for: whether ⌘ Z is still its own. */
  keeps?: () => boolean;
  /** When it is taken away, once it has closed. */
  gone: number | null;
  /** It goes because its time ran out: a press that was on its way to it still finds it. */
  late: boolean;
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
  /** A press has come down on a line on its way out. One whose time ran out stands again, for that press and 1.5 s after it. */
  caught(line: ToastLine): void;
  /** Runs its undo or its action and closes it. False while an undo is waited for, and where it undid nothing: the line
   *  stays. */
  press(line: ToastLine): boolean;
  /** The line of the last act that may still be undone, shown or still waiting: ⌘ Z is its own. While its undo is waited
   *  for it is so until a history has done a later step, and for 8 s: one that never ends does not keep it. */
  undoable(): ToastLine | undefined;
  /** All of them have moved: the stack was raised, or let down. */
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

const isPromise = (answer: unknown): answer is PromiseLike<unknown> => typeof (answer as PromiseLike<unknown> | null | undefined)?.then === 'function';

/** Whether `b` says again what `a` says: the same act, or the same words with nothing to press. */
const again = (a: ToastOptions, b: ToastOptions): boolean =>
  b.undo ? a.undo === b.undo : !a.undo && !a.action && !b.action && a.id === undefined && a.title === b.title && a.text === b.text && a.tone === b.tone && !a.loading === !b.loading;

/** Whether a press meant for `a` would do something else on `b`, or put away what nobody has read yet: how its work ended. */
const another = (a: ToastOptions, b: ToastOptions): boolean => a.undo !== b.undo || a.action?.label !== b.action?.label || a.tone !== b.tone || !a.loading !== !b.loading;

/** `linger`: how long a closing line stays drawn (ms). `modals`: the modal surfaces open now. */
export function toastStack(linger: () => number, modals: () => readonly unknown[]): ToastStack {
  let drawn: readonly ToastLine[] = [];
  let waiting: ToastLine[] = [];
  const holds = new Set<Hold>();
  const heard = new Set<() => void>();
  const unwatch = new WeakMap<ToastLine, () => void>();
  let version = 0;
  let made = 0;
  let shown = 0;
  let running = false;
  let since = 0;
  let clock: ReturnType<typeof setTimeout> | undefined;

  const open = (): ToastLine[] => drawn.filter((line) => line.gone === null);
  const held = (): boolean => holds.size > (holds.has('away') ? 1 : 0);

  const changed = (): void => {
    const up = open();
    up.forEach((line, i) => {
      const place = up.length - 1 - i;
      if (line.place !== place) Object.assign(line, { place, moved: Date.now() });
    });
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
    drawn = drawn.filter((line) => line.gone === null || line.gone > since || forget(line));
    for (const line of open()) if (line.left <= 0) shut(line, true);
    changed();
  };

  const forget = (line: ToastLine): false => {
    unwatch.get(line)?.();
    unwatch.delete(line);
    return false;
  };
  const shut = (line: ToastLine, late = false): void => {
    // Whether its act is undone some other way is heard for as long as it may stand again.
    if (!late) forget(line);
    line.late = late;
    line.gone = Date.now() + linger();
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
    } else line.late = false;
  };
  const caught = (line: ToastLine): void => {
    if (!line.late || !drawn.includes(line)) return;
    count();
    Object.assign(line, { gone: null, late: false, left: LEAST_MS });
    changed();
  };

  /** Which of these gives way to one more: the oldest, those that stay last. */
  const eldest = (lines: readonly ToastLine[]): ToastLine => lines.find((line) => line.left < Infinity) ?? lines[0]!;

  const add = (line: ToastLine): void => {
    const up = open();
    drawn = [...drawn, line];
    line.moved = Date.now();
    if (up.length < MOST) return;
    // One is seen to leave for another; in a rush of them the ones before it are gone at once.
    drawn = drawn.filter((other) => other.gone === null || other.place < MOST || forget(other));
    const out = eldest(up);
    shut(out);
    out.place = MOST;
  };

  /** The hold is over: every line has time to be read, and what was said meanwhile comes in. */
  const release = (): void => {
    for (const line of open()) line.left = Math.max(line.left, LEAST_MS);
    if (held()) return;
    const next = waiting;
    waiting = [];
    next.forEach(add);
  };

  /** What its undo came to, said on the line itself, its time over again. */
  const say = (line: ToastLine, answer: ToastLine['answer'], ms: number): void => {
    count();
    Object.assign(line, { answer, left: ms, said: line.said + 1, moved: Date.now() });
    changed();
  };

  const press = (line: ToastLine): boolean => {
    const { options } = line;
    const { undo, action } = options;
    if (line.gone !== null) return true;
    if (line.answer === 'waited') return false;
    // What it ran may have written the answer over the line ("The layer is back"): that stays.
    const mine = (): boolean => line.options === options && line.gone === null;
    const end = (done: boolean): void => {
      if (!mine()) return;
      if (done) close(line);
      else if (undo && newsOf.get(undo)?.covered()) say(line, 'later', Math.max(timeOf(options), LONG_MS));
      else say(line, 'never', SHORT_MS);
    };
    let answer: unknown = !undo;
    try {
      if (undo) answer = undo();
      else action?.run();
    } finally {
      // One that throws has undone nothing, and its error is the application's to hear.
      if (!isPromise(answer)) end(answer !== false);
    }
    if (!isPromise(answer)) return answer !== false;
    if (mine()) {
      count();
      const [done, until] = [steps.done, Date.now() + LONG_MS];
      Object.assign(line, { answer: 'waited', left: Infinity, keeps: () => steps.done === done && Date.now() < until });
      changed();
    }
    answer.then(
      (said) => end(said !== false),
      (error) => {
        end(false);
        throw error;
      },
    );
    return false;
  };

  return {
    show(given) {
      const options: ToastOptions = typeof given === 'string' ? { title: given } : given;
      const up = open();
      let line = [...up, ...waiting].find((other) => (options.id === undefined ? again(other.options, options) : other.id === options.id));
      count();
      if (line) {
        if (line.answer !== null || another(line.options, options)) line.moved = Date.now();
        Object.assign(line, { options, said: line.said + 1, under: modals(), answer: null });
        forget(line);
      } else {
        made += 1;
        line = { key: made, id: options.id ?? `toast-${made}`, options, left: 0, place: 0, moved: 0, said: 1, nth: 0, answer: null, gone: null, late: false, under: modals() };
        if (held()) {
          waiting.push(line);
          if (waiting.length > MOST) close(eldest(waiting.slice(0, MOST)));
        } else add(line);
      }
      line.left = timeOf(options);
      line.nth = shown += 1;
      // Its act undone some other way (the application's own Undo button, a menu): there is nothing left for it to say.
      // What stood over it undone: it says its own words again.
      const mine = line;
      const stop = options.undo && newsOf.get(options.undo)?.watch((undone) => {
        if (undone) close(mine);
        else if (mine.answer === 'later') say(mine, null, timeOf(options));
      });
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
    caught,
    press,
    undoable() {
      const last = [...open(), ...waiting].filter((line) => line.options.undo && line.answer !== 'never').sort((a, b) => a.nth - b.nth).at(-1);
      return last?.answer === 'waited' && !last.keeps?.() ? undefined : last;
    },
    moved: () => open().forEach((line) => void (line.moved = Date.now())),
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
