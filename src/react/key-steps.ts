// Steps by the keys as one gesture each: the key's press is an input, and its release the commit, so a press is one
// commit and a key held down (repeating) is still one commit, on key up. Another key, a lost focus or the part's end
// commits the step in hand first; Esc takes it back with nothing committed. With a part's hold (commit-hold.ts), each
// input and commit is kept there, so the part's next gesture begins where the step ended, however late it is applied.
import type { CommitHold } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import type { Commit } from './types.ts';

/**
 * A key still held down when Esc took its gesture back goes on repeating. Those repeats start nothing (no new gesture,
 * no commit at their release) until the key is released, or pressed again: one rule for every part that steps by keys.
 */
export type EscapedKey = {
  /** Esc took back the gesture of `key`, which may still be down. */
  escaped(key: string | null | undefined): void;
  /** A keydown to leave alone: a repeat of the key Esc took back. A fresh press of it ends the rule. */
  ignores(event: { key: string; repeat?: boolean }): boolean;
  /** A keyup: the key is up, so the rule ends. */
  released(key: string): void;
};

export function escapedKey(): EscapedKey {
  let down: string | null = null;
  return {
    escaped(key) {
      down = key ?? null;
    },
    ignores(event) {
      if (down === null || event.key !== down) return false;
      if (event.repeat) return true;
      down = null;
      return false;
    },
    released(key) {
      if (key === down) down = null;
    },
  };
}

export type KeySteps<T> = {
  /** A press (or a repeat, `repeat`) of `key`: the next value from the one in hand. A repeat of a key whose step Esc
   *  took back does nothing. */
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
      events.cancel(r.from, r.gesture);
      return;
    }
    events.hold?.keep({ value: r.now, from: r.from });
    events.hold?.answer(events.commit({ value: r.now, from: r.from, gesture: r.gesture, label: events.label() }));
  };
  return {
    step(key, current, next, repeat = false) {
      if (esc.ignores({ key, repeat })) return;
      if (run && run.key !== key) settle();
      if (!run) run = { key, from: current, now: current, gesture: nextGesture('key') };
      run.now = next(run.now);
      read().input(run.now, run.gesture);
    },
    release(key) {
      esc.released(key);
      if (run?.key === key) settle();
    },
    settle,
    cancel() {
      const r = run;
      run = null;
      if (!r) return false;
      esc.escaped(r.key);
      read().cancel(r.from, r.gesture);
      return true;
    },
    live: () => run !== null,
  };
}
