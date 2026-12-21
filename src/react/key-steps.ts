// Steps by the keys as one gesture each: the key's press is an input, and its release the commit, so a press is one
// commit and a key held down (repeating) is still one commit, on key up. Another key, a lost focus or the part's end
// commits the step in hand first; Esc takes it back with nothing committed. With a part's hold (commit-hold.ts), each
// input and commit is kept there, so the part's next gesture begins where the step ended, however late it is applied.
import type { CommitHold } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import type { Commit } from './types.ts';

/**
 * Keys still held down when Esc took a gesture back go on repeating (one arrow, or two). Those repeats start nothing
 * (no new gesture, no commit at their release) until a key is freshly pressed: one rule for every part that steps by
 * keys.
 */
export type EscapedKey = {
  /** Esc took back a gesture of the keys. */
  escaped(): void;
  /** A keydown to leave alone: a repeat, after Esc and before any fresh press. A fresh press ends the rule. */
  ignores(event: { repeat?: boolean }): boolean;
};

export function escapedKey(): EscapedKey {
  let quiet = false;
  return {
    escaped() {
      quiet = true;
    },
    ignores(event) {
      if (!event.repeat) quiet = false;
      return quiet;
    },
  };
}

export type KeySteps<T> = {
  /** A press (or a repeat, `repeat`) of `key`: the next value from the one in hand. After Esc, repeats do nothing
   *  until a key is freshly pressed. */
  step(key: string, current: T, next: (now: T) => T, repeat?: boolean): void;
  /** The release of `key`: its commit, when it changed something. */
  release(key: string): void;
  /** Commits whatever step is in hand (focus left, another gesture began). */
  settle(): void;
  /** Esc: back to where the step began, nothing committed. Says whether there was one. */
  cancel(): boolean;
  live(): boolean;
};

export type KeyStepEvents<T> = {
  input(value: T, gesture: string): void;
  /** Its result is the consumer's: `false` (not applied) ends the hold. */
  commit(commit: Commit<T>): unknown;
  cancel(from: T, gesture: string): void;
  label(): string;
  same?(a: T, b: T): boolean;
  /** The part's hold of its commits (commit-hold.ts): the caller reads the step's start (`current`) through it. */
  hold?: CommitHold<T>;
};

export function keySteps<T>(read: () => KeyStepEvents<T>): KeySteps<T> {
  let run: { key: string; from: T; now: T; gesture: string } | null = null;
  const esc = escapedKey();
  const settle = (): void => {
    const r = run;
    run = null;
    if (!r) return;
    const events = read();
    const same = events.same ?? Object.is;
    // A step that came back where it began is told as a cancel: one commit or one cancel a gesture.
    if (same(r.from, r.now)) {
      events.cancel(events.hold ? events.hold.back(r.from) : r.from, r.gesture);
      return;
    }
    events.hold?.keep({ value: r.now, from: r.from });
    events.hold?.answer(events.commit({ value: r.now, from: r.from, gesture: r.gesture, label: events.label() }));
  };
  return {
    step(key, current, next, repeat = false) {
      if (esc.ignores({ repeat })) return;
      // Another key ends the step in hand as its own commit. Inside <HoldCommits> the next begins where that one left
      // the value (the value given does not show that commit yet); outside, from the value given, as ever.
      const left = run && run.key !== key && read().hold?.inside ? { value: run.now } : null;
      if (run && run.key !== key) settle();
      const at = left ? left.value : current;
      if (!run) run = { key, from: at, now: at, gesture: nextGesture('key') };
      run.now = next(run.now);
      read().input(run.now, run.gesture);
    },
    release(key) {
      if (run?.key === key) settle();
    },
    settle,
    cancel() {
      const r = run;
      run = null;
      if (!r) return false;
      esc.escaped();
      const events = read();
      events.cancel(events.hold ? events.hold.back(r.from) : r.from, r.gesture);
      return true;
    },
    live: () => run !== null,
  };
}
