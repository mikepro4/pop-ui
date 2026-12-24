'use client';
// One value changed from several controls: a spring by its picture and its two numbers, a stagger by a curve, its bars,
// an order and a gap. Whichever control a gesture is made in, it goes through one place: one in hand at a time, many
// inputs, one commit or one cancel of the whole value. A gesture that begins while another is in hand ends that one
// first, as its own; one that was only being tried on (a rest on a line of a library) is put back instead. A gesture
// that has had its end is not heard again, whatever still speaks of it.
//
// What a gesture reaches is drawn by the part's own `paint`, with no render; the part renders at the gesture's end.
import { useMemo, useRef, useState } from 'react';
import { sameData, useCommitHold } from './commit-hold.ts';
import { useGestureEnds, type GestureEnds } from './gesture-ends.ts';
import { nextGesture } from './gesture.ts';
import type { GestureKind, ValueEvents } from './types.ts';
import { useLatest } from './use-pointer-drag.ts';

/** What the controls of a value tell it. */
export type Whole<T> = {
  /** What the gesture began from; ends the one in hand first when it is another's. `letGo` stops what makes it (a dial's
   *  scale still running) when another gesture ends it. Null for a gesture that has had its end. */
  take(gesture: string, letGo?: () => void): T | null;
  input(next: T, gesture: string): void;
  /** What the application answered; `false` too when nothing came of it (it is where it began, or has had its end). */
  commit(next: T, gesture: string, label?: string): unknown;
  cancel(gesture: string): void;
  /** Ends what is in hand, as its own gesture. */
  settle(): void;
  /** One commit with no gesture before it (a line of a menu, a button), of a value or of a change to the one there is
   *  once what was in hand has ended; false when nothing came of it. */
  set(next: T | ((now: T) => T), kind: GestureKind): boolean;
  /** What a gesture begun now would begin from. */
  now(): T;
  /** Whether a pointer has hold of the value. */
  dragged(): boolean;
  /** Puts back what is in hand, if anything is: the application no longer takes what it would come to. */
  giveUp(): void;
  /** Where the gesture in hand began; undefined with none (one with no input yet is none). */
  begun(): T | undefined;
};

export type WholeSource<T> = {
  /** What the application gives. */
  value: T;
  events: ValueEvents<T>;
  /** What a change from one to the other is called. */
  label(from: T, next: T): string;
  off: boolean;
  /** For a value of several things, of which a gesture changes one: `on`, the gesture's own, with what is otherwise in
   *  `now` than in `was`, the application's as it began and as it is. Without it a gesture's end is of the whole value. */
  onto?(on: T, was: T, now: T): T;
  /** Several values at once: a change is told also when it is to the one given. */
  mixed?: boolean;
  /** Draws what a gesture has reached, outside React. */
  paint(next: T): void;
  /** Says a commit the application took: after what the control it was made in says of its own, so it is what is heard. */
  say(value: T): void;
  view(): Window | null | undefined;
};

export type WholeValue<T> = {
  run: Whole<T>;
  /** Drawn, and begun from, with no gesture in hand: what is given, or a commit the application has not applied yet. */
  value: T;
  /** What the gesture in hand has reached; null with none, and once the application has given something else. */
  reached: { readonly current: T | null };
  /** One more at the end of every gesture. */
  ended: number;
};

const TRIED = /^rest:/;
const HELD = /^(drag|scrub|dial):/;

export function useWhole<T>(source: WholeSource<T>): WholeValue<T> {
  const [ended, setEnded] = useState(0);
  const hold = useCommitHold<T>(source.view);
  const value = hold.read(source.value);
  const reached = useRef<T | null>(null);
  const given = useRef(source.value);
  if (!sameData(given.current, source.value)) reached.current = null;
  given.current = source.value;
  // Where the gesture just ended left the value, until the next drawing: one begun before it begins from there.
  const fresh = useRef<{ value: T } | null>(null);
  fresh.current = null;
  const latest = useLatest({ source, hold });
  /** The gesture in hand: what the application gave as its first input came, and what its last one was. */
  const course = useRef<{ was: T; at: T } | null>(null);
  const onto = (value: T): T => {
    const { source: s } = latest.current;
    return s.onto && course.current ? s.onto(value, course.current.was, s.value) : value;
  };
  const over = useRef<string[]>([]);

  const now = (): T => (fresh.current ? fresh.current.value : latest.current.hold.read(latest.current.source.value));
  const close = (gesture: string): void => {
    over.current = [...over.current.slice(-15), gesture];
    course.current = null;
    reached.current = null;
  };
  const ends: GestureEnds<T> = useGestureEnds<T>({
    get label() {
      const at = now();
      return latest.current.source.label(onto(ends.begun() ?? at), course.current ? onto(course.current.at) : at);
    },
    get value() {
      return now();
    },
    given: source.value,
    hold,
    onto,
    events: {
      onInput: (next, gesture) => {
        reached.current = next;
        latest.current.source.paint(next);
        latest.current.source.events.onInput?.(next, gesture);
      },
      onCommit: (c) => {
        close(c.gesture);
        const result = latest.current.source.events.onCommit(c) as unknown;
        fresh.current = result === false ? null : { value: c.value };
        if (result !== false) queueMicrotask(() => latest.current.source.say(c.value));
        return result as void;
      },
      onCancel: (from, gesture) => {
        close(gesture);
        // With a commit still held that one is drawn, as before the gesture; else what the application is told to put back.
        fresh.current = latest.current.hold.until() === null ? { value: from } : null;
        latest.current.source.events.onCancel?.(from, gesture);
      },
    },
    ended: () => setEnded((n) => n + 1),
  });

  const run = useMemo<Whole<T>>(() => {
    let holder: { gesture: string; letGo: (() => void) | undefined } | null = null;
    const own: Whole<T> = {
      take(gesture, letGo) {
        if (over.current.includes(gesture)) return null;
        if (holder?.gesture !== gesture) own.settle();
        holder = { gesture, letGo: letGo ?? holder?.letGo };
        return ends.begun() ?? now();
      },
      input(next, gesture) {
        if (own.take(gesture) === null) return;
        course.current = { was: ends.begun() === undefined ? latest.current.source.value : course.current!.was, at: next };
        ends.input(next, gesture);
      },
      commit(next, gesture, label) {
        const from = own.take(gesture);
        if (from === null) return false;
        holder = null;
        // One that came back where it began, or was held there by a limit, is told as a cancel, if it was told at all.
        if (!latest.current.source.mixed && sameData(onto(next), onto(from))) {
          if (ends.begun() !== undefined) ends.cancel(from, gesture);
          return false;
        }
        return ends.commit({ value: next, from, gesture, label: label ?? latest.current.source.label(from, next) });
      },
      cancel(gesture) {
        if (over.current.includes(gesture)) return;
        holder = null;
        ends.cancel(latest.current.source.value, gesture);
      },
      settle() {
        const last = holder;
        holder = null;
        if (last && TRIED.test(last.gesture)) {
          if (ends.begun() !== undefined) ends.cancel(latest.current.source.value, last.gesture);
        } else ends.finish();
        last?.letGo?.();
      },
      set(next, kind) {
        own.settle();
        const { source: s } = latest.current;
        const from = now();
        const to = typeof next === 'function' ? (next as (now: T) => T)(from) : next;
        if (s.off || (!s.mixed && sameData(to, from))) return false;
        return ends.commit({ value: to, from, gesture: nextGesture(kind), label: s.label(from, to) }) !== false;
      },
      now: () => now(),
      giveUp() {
        const last = holder;
        holder = null;
        if (last && ends.begun() !== undefined) ends.cancel(latest.current.source.value, last.gesture);
        last?.letGo?.();
      },
      dragged: () => holder !== null && HELD.test(holder.gesture) && ends.begun() !== undefined,
      begun: () => ends.begun(),
    };
    return own;
  }, []);

  return { run, value, reached, ended };
}
