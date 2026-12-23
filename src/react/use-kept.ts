'use client';
// A value the application keeps whole (a list, a span) and a part changes from several places at once: a drag, a held
// key, a popover's fields, a menu's lines. One gesture at a time, each ended by one commit or one cancel
// (gesture-ends.ts), and a commit that a slow store has not given back yet is held (commit-hold.ts). Every change is a
// function of the value as it is at that moment, so what others have changed in it meanwhile stays; and a second
// command in the same event reads what the first has left, before anything is drawn again.
import { useRef, useState } from 'react';
import { useCommitHold } from './commit-hold.ts';
import { useGestureEnds } from './gesture-ends.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { Commit } from './types.ts';

export type Doing = {
  gesture: string;
  /** What it is called in a history. */
  label: string;
  /** Which thing of the value it changes. */
  of: string;
};

export type KeptSource<T> = {
  /** What the application gives. */
  given: T;
  onInput?: ((value: T, gesture: string) => void) | undefined;
  /** `false`: not applied. */
  onCommit(commit: Commit<T>, of: string): unknown;
  onCancel?: ((from: T, gesture: string) => void) | undefined;
  /** Whether `of` is in both as it is in the other: a gesture that has changed nothing is no commit. */
  same(a: T, b: T, of: string): boolean;
  /** Whether `of` is in it: a gesture on a thing that others have taken away meanwhile is over, with its cancel. */
  has(value: T, of: string): boolean;
  /** The value as it is `now` with `of` as it was `before`: what a commit's `from` is, and what a cancel hands back. */
  back(now: T, before: T, of: string): T;
  /** After each end, once it has been told: what is drawn of `of` is the application's again. */
  ended(of: string, gesture: string): void;
  view(): Window | null | undefined;
};

export type Kept<T> = {
  /** What is drawn at rest: what is given, or a commit still held. */
  drawn: T;
  /** The value as this event has left it so far. */
  now(): T;
  /** The gesture in hand, and the value it has reached; null with none. */
  hand(): (Doing & { readonly value: T }) | null;
  /** A move of a gesture. False when it is not heard: that gesture has ended. */
  input(change: (now: T) => T, doing: Doing): boolean;
  /** The end of a gesture, or a command of one step. True when it was told and not refused. */
  commit(change: (now: T) => T, doing: Doing): boolean;
  /** Takes back the gesture in hand (this one, when it is named). */
  cancel(gesture?: string): void;
  /** Ends the gesture in hand with its commit (but for `but`, which goes on): another begins, or its place closes. */
  finish(but?: string): void;
};

type Hand<T> = Doing & { value: T; from: T; change(now: T): T };

export function useKept<T>(source: KeptSource<T>): Kept<T> {
  const hold = useCommitHold<T>(source.view);
  const drawn = hold.read(source.given);
  const latest = useRef({ source, drawn });
  latest.current = { source, drawn };
  const [, draw] = useState(0);
  const hand = useRef<Hand<T> | null>(null);
  const doing = useRef<Doing>({ gesture: '', label: '', of: '' });
  /** What a command of this event has left, read in place of the drawn value until the event is over. */
  const ahead = useRef<{ value: T } | null>(null);
  const went = useRef(false);
  /** The gestures that ended last: what still speaks of one of them neither changes anything nor ends another. */
  const over = useRef<readonly string[]>([]);
  const now = (): T => (ahead.current ? ahead.current.value : latest.current.drawn);
  const leave = (value: T): void => {
    const left = (ahead.current = { value });
    queueMicrotask(() => {
      if (ahead.current === left) ahead.current = null;
    });
  };
  const ended = (): void => {
    const { of, gesture } = doing.current;
    over.current = [...over.current.slice(-7), gesture];
    latest.current.source.ended(of, gesture);
    draw((n) => n + 1);
  };
  /** Tells the application of an end. What it throws is its own to hear, and the gesture is over all the same: nothing
   *  was taken, and what it gives is drawn. */
  const tell = <R>(end: () => R): R => {
    try {
      return end();
    } catch (error) {
      ahead.current = null;
      hold.answer(false);
      ended();
      throw error;
    }
  };
  const ends = useGestureEnds<T>({
    get label() {
      return doing.current.label;
    },
    get value() {
      return now();
    },
    given: source.given,
    hold,
    events: {
      onInput: (value, gesture) => latest.current.source.onInput?.(value, gesture),
      onCommit(commit) {
        const { source } = latest.current;
        const { of } = doing.current;
        hand.current = null;
        leave(commit.value);
        const answer = tell(() => source.onCommit({ ...commit, from: source.back(commit.value, commit.from, of) }, of));
        went.current = answer !== false;
        if (!went.current) ahead.current = null;
        return answer as void;
      },
      onCancel(from, gesture) {
        const { source, drawn } = latest.current;
        const { of } = doing.current;
        const began = hand.current;
        hand.current = null;
        // What has been taken away does not come back with a cancel.
        const back = (now: T, before: T): T => (source.has(now, of) ? source.back(now, before, of) : now);
        if (began) leave(back(drawn, began.from));
        tell(() => source.onCancel?.(back(source.given, from), gesture));
      },
    },
    ended,
  });
  const cancel = (gesture?: string): void => {
    const h = hand.current;
    if (h && (gesture === undefined || gesture === h.gesture)) ends.cancel(h.from, h.gesture);
  };
  const finish = (but?: string): void => {
    const h = hand.current;
    if (h && h.gesture !== but) commit(h.change, h);
  };
  useBrowserLayoutEffect(() => {
    if (hand.current && !source.has(drawn, hand.current.of)) cancel();
  });
  const commit = (change: (now: T) => T, what: Doing): boolean => {
    if (over.current.includes(what.gesture)) return false;
    finish(what.gesture);
    doing.current = what;
    const from = hand.current ? hand.current.from : now();
    const value = change(now());
    if (latest.current.source.same(value, from, what.of)) {
      cancel(what.gesture);
      return false;
    }
    went.current = false;
    ends.commit({ value, from, gesture: what.gesture, label: what.label });
    return went.current;
  };
  return {
    drawn,
    now,
    hand: () => hand.current,
    input(change, what) {
      if (over.current.includes(what.gesture)) return false;
      finish(what.gesture);
      doing.current = what;
      const from = now();
      const value = change(from);
      hand.current = { ...what, change, value, from: hand.current?.from ?? from };
      ends.input(value, what.gesture);
      return hand.current !== null;
    },
    commit,
    cancel,
    finish,
  };
}
