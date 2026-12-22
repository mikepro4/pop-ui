// Steps by the keys as one gesture: a press is an input, and the release the commit, so a press is one commit and a
// key held down (repeating) is still one commit, on key up. Arrows held together are one gesture too: from the first
// press, every arrow's steps (its repeats, ⇧ or ⌥ steps) move one running value, and the gesture commits once, when
// the last arrow still down is released, from where the first press began. A lost focus or the part's end commits it
// first, and so does ⌘, after which the run cannot trust its keys down (`endsRun`); Esc takes all of it back with
// nothing committed. With a part's hold (commit-hold.ts), its commit is kept
// there, so the part's next gesture begins where this one ended, however late it is applied.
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

/**
 * Whether a key event ends a run of keys in hand, with its commit. A Mac never sends the keyup of a key released while
 * ⌘ is down, so after ⌘ (pressed or released, or a key pressed with it) the run cannot trust its keys down any more.
 * Nothing else ends it here: ⌃, a letter or a dead key leave a held arrow going, as they always did (focus leaving ends
 * it, by the part's blur). After it the keys still down start nothing until freshly pressed (escapedKey). (No run
 * starts while ⌘ is down: every part leaves an arrow pressed with it alone.)
 */
export function endsRun(event: { key: string; metaKey?: boolean }): boolean {
  return event.key === 'Meta' || !!event.metaKey;
}

export type KeySteps<T> = {
  /** A press (or a repeat, `repeat`) of `key`: the next value from the one in hand, begun at `current` if no key is
   *  down yet. After Esc, repeats do nothing until a key is freshly pressed. */
  step(key: string, current: T, next: (now: T) => T, repeat?: boolean): void;
  /** The release of `key`: when it was the last one down, the gesture's commit (if it changed something). */
  release(key: string): void;
  /** Commits whatever step is in hand (focus left, another gesture began). */
  settle(): void;
  /** Every key event on the part, first: one that ends the run (`endsRun`) commits it, and the keys still down then
   *  start nothing until freshly pressed. */
  heed(event: { key: string; metaKey?: boolean }): void;
  /** Focus left the part: the run in hand commits, and the keys still down start nothing until freshly pressed. */
  leave(): void;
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
  /** The gesture in hand: the keys down in it, where it began, the value it has reached. */
  let run: { down: Set<string>; from: T; now: T; gesture: string; back: () => T } | null = null;
  const esc = escapedKey();
  const settle = (): void => {
    const r = run;
    run = null;
    if (!r) return;
    const events = read();
    const same = events.same ?? Object.is;
    // A step that came back where it began is told as a cancel: one commit or one cancel a gesture.
    if (same(r.from, r.now)) {
      events.cancel(r.back(), r.gesture);
      return;
    }
    events.hold?.keep({ value: r.now, from: r.from });
    // The commit first, by itself: inside `hold?.answer(…)` it would not be made at all without a hold.
    const answer = events.commit({ value: r.now, from: r.from, gesture: r.gesture, label: events.label() });
    events.hold?.answer(answer);
  };
  return {
    step(key, current, next, repeat = false) {
      if (esc.ignores({ repeat })) return;
      // Another arrow while one is down joins the gesture in hand: it moves on from the value that one reached.
      if (!run) run = { down: new Set(), from: current, now: current, gesture: nextGesture('key'), back: read().hold?.start(current) ?? (() => current) };
      run.down.add(key);
      run.now = next(run.now);
      read().input(run.now, run.gesture);
    },
    release(key) {
      if (run?.down.delete(key) && run.down.size === 0) settle();
    },
    settle,
    heed(event) {
      if (!run || !endsRun(event)) return;
      settle();
      esc.escaped();
    },
    leave() {
      if (!run) return;
      settle();
      esc.escaped();
    },
    cancel() {
      const r = run;
      run = null;
      if (!r) return false;
      esc.escaped();
      read().cancel(r.back(), r.gesture);
      return true;
    },
    live: () => run !== null,
  };
}
