// Steps by the keys as one gesture each: the key's press is an input, and its release the commit, so a press is one
// commit and a key held down (repeating) is still one commit, on key up. Another key, a lost focus or the part's end
// commits the step in hand first; Esc takes it back with nothing committed. With a part's hold (commit-hold.ts), each
// input and commit is kept there, so the part's next gesture begins where the step ended, however late it is applied.
import type { CommitHold } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import type { Commit } from './types.ts';

export type KeySteps<T> = {
  /** A press (or a repeat) of `key`: the next value from the one in hand. */
  step(key: string, current: T, next: (now: T) => T): void;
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
  commit(commit: Commit<T>): void;
  cancel(from: T, gesture: string): void;
  label(): string;
  same?(a: T, b: T): boolean;
  /** The part's hold of its commits: the caller reads the step's start (`current`) through it. */
  hold?: CommitHold<T>;
};

export function keySteps<T>(read: () => KeyStepEvents<T>): KeySteps<T> {
  let run: { key: string; from: T; now: T; gesture: string } | null = null;
  const settle = (): void => {
    const r = run;
    run = null;
    if (!r) return;
    const events = read();
    const same = events.same ?? Object.is;
    if (same(r.from, r.now)) {
      events.hold?.forget();
      return;
    }
    events.hold?.keep({ value: r.now, from: r.from });
    events.commit({ value: r.now, from: r.from, gesture: r.gesture, label: events.label() });
  };
  return {
    step(key, current, next) {
      if (run && run.key !== key) settle();
      if (!run) run = { key, from: current, now: current, gesture: nextGesture('key') };
      run.now = next(run.now);
      const events = read();
      events.hold?.input(run.now);
      events.input(run.now, run.gesture);
    },
    release(key) {
      if (run?.key === key) settle();
    },
    settle,
    cancel() {
      const r = run;
      run = null;
      if (!r) return false;
      read().hold?.forget();
      read().cancel(r.from, r.gesture);
      return true;
    },
    live: () => run !== null,
  };
}
