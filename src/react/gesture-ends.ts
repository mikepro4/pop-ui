'use client';
// One gesture, one end. A part whose value is changed from more than one place (its own drag, its number field, a Dial
// in its sheet) passes all of them through here: the inputs go out as they come, and each gesture ends in exactly one
// commit or one cancel, whichever place it was made in. What closes under a gesture still open (a sheet let down while
// minus and plus are being pressed) ends it with its commit; the part going away ends it with its cancel; an end told
// twice is told once.
import { useEffect, useRef } from 'react';
import { sameData, type CommitHold } from './commit-hold.ts';
import type { Commit, ValueEvents } from './types.ts';

export type GestureEnds<T> = {
  input(value: T, gesture: string): void;
  commit(commit: Commit<T>): unknown;
  /** `from` is what to hand back, unless the part's own `hold` knows better. */
  cancel(from: T, gesture: string): void;
  /** Ends the gesture in hand, if any, with its commit; but `but` is left going. */
  finish(but?: string): void;
  /** Where the gesture in hand began; undefined with none (one with no input yet is none). */
  begun(): T | undefined;
};

type Source<T> = {
  label: string;
  /** What the part draws: where a gesture begins. */
  value: T;
  /** What the application gives: what a cancel hands back when the part draws a commit it has not taken yet. */
  given: T;
  /** The hold of the value as a whole, when what made the gesture holds only a part of it (one number of two). */
  hold?: CommitHold<T>;
  events: ValueEvents<T>;
  /** A value told of the gesture in hand, with what the application has changed besides since it began. */
  onto?: (value: T) => T;
  /** After each end: the part draws again from what it is given. */
  ended?: () => void;
};

export function useGestureEnds<T>(source: Source<T>): GestureEnds<T> {
  const latest = useRef(source);
  latest.current = source;
  const kit = useRef<(GestureEnds<T> & { drop(): void }) | null>(null);
  kit.current ??= makeEnds(() => latest.current);
  useEffect(() => () => kit.current?.drop(), []);
  return kit.current;
}

function makeEnds<T>(read: () => Source<T>): GestureEnds<T> & { drop(): void } {
  let live: { gesture: string; from: T; back: () => T; at: T } | null = null;
  // The gestures ended last: what still speaks of one of them is not heard.
  let over: string[] = [];
  const close = (gesture: string): void => {
    over = [...over.slice(-7), gesture];
    live = null;
  };
  /** Read before the gesture is over: it is of the one in hand. */
  const onto = (value: T, gesture: string): T => (live?.gesture === gesture ? (read().onto?.(value) ?? value) : value);
  const send = ({ value, from, ...rest }: Commit<T>): unknown => {
    const { hold, events, ended } = read();
    const commit: Commit<T> = { ...rest, value: onto(value, rest.gesture), from: onto(from, rest.gesture) };
    close(commit.gesture);
    hold?.keep(commit);
    const result = events.onCommit(commit);
    hold?.answer(result);
    ended?.();
    return result;
  };
  const giveBack = (start: T, gesture: string): void => {
    const { events, ended } = read();
    const from = onto(start, gesture);
    close(gesture);
    events.onCancel?.(from, gesture);
    ended?.();
  };
  const finish = (but?: string): void => {
    const run = live;
    if (!run || run.gesture === but) return;
    if (sameData(onto(run.at, run.gesture), onto(run.from, run.gesture))) giveBack(run.back(), run.gesture);
    else send({ value: run.at, from: run.from, gesture: run.gesture, label: read().label });
  };
  return {
    input(value, gesture) {
      if (over.includes(gesture)) return;
      finish(gesture);
      if (!live) {
        const { value: from, given, hold } = read();
        live = { gesture, from, back: hold ? hold.start(from) : () => given, at: value };
      }
      live.at = value;
      read().events.onInput?.(onto(value, gesture), gesture);
    },
    commit(commit) {
      if (over.includes(commit.gesture)) return undefined;
      finish(commit.gesture);
      return send(commit);
    },
    cancel(from, gesture) {
      if (over.includes(gesture)) return;
      giveBack(live?.gesture === gesture && read().hold ? live.back() : from, gesture);
    },
    finish,
    begun: () => live?.from,
    drop() {
      if (live) giveBack(live.back(), live.gesture);
    },
  };
}
