'use client';
// Two numbers that are one value (a Pair's width and height, a ValueRange's from and to). Each number, and the span
// between them, is a value of its own under useValue, so its steps, rounding, limits, units, keys and drags are
// Value's; here their gestures become gestures of the two together. Every input and every commit carries both numbers,
// `from` is both as the gesture began, and what one number does to the other is worked out from there, never from the
// last input, so nothing drifts over a long drag. One gesture at a time over the two: one that begins ends the other's.
import { useMemo, useRef, useState } from 'react';
import { sameData, useCommitHold } from './commit-hold.ts';
import { useGestureEnds, type GestureEnds } from './gesture-ends.ts';
import { nextGesture } from './gesture.ts';
import type { Commit, ValueEvents } from './types.ts';
import type { ValueCore, ValueInside } from './use-value.ts';

export type Two = readonly [number, number];

export type TwoOptions = ValueEvents<Two> & {
  label: string;
  value: Two | undefined;
  /** Where the uncontrolled form begins. */
  first: Two;
  view: () => Window | null | undefined;
  /** Both numbers drawn outside React, while a gesture goes on. */
  draw?: (at: Two) => void;
  /** After a commit made here: from what, to what, and by which of the values. */
  told?: (value: Two, from: Two, who: string) => void;
};

/** What one of the values under the two is given: its events, and how it stands with the others. */
export type OneOfTwo = Required<ValueEvents<number>> & {
  core: Pick<ValueCore, 'before' | 'busy'> & { draw: (at: number) => void };
  /** Each render, the value's own hook, so the others can end its gesture. */
  join(v: Pick<ValueInside, 'settle' | 'dragged'>): void;
};

export type Joined = {
  /** Both numbers as drawn: what is given, or a commit of ours not applied yet. */
  value: Two;
  /** Both as the gesture in hand began; with none, `value`. Limits and proportions are worked out from these. */
  base: Two;
  /**
   * A value under the two. `who` names it; `spread` gives both numbers when it stands at `at` and the gesture began
   * from `from`; `pick` reads it from both. `reset` words a commit's label when it is a reset's.
   */
  one(who: string, own: { label: string; pick: (two: Two) => number; spread: (at: number, from: Two) => Two; resetLabel: string }): OneOfTwo;
  /** Both at once, as one commit (a reset of the two); with `all`, also where the two stand there already. */
  set(value: Two, label: string, all?: boolean): void;
  ends: GestureEnds<Two>;
};

export function useTwo(options: TwoOptions): Joined {
  const [own, setOwn] = useState<Two>(options.first);
  const [, redraw] = useState(0);
  const hold = useCommitHold<Two>(options.view);
  const given = options.value ?? own;
  const value = hold.read(given);
  // Where the gesture just ended left the two, until the next render: one begun before it begins from there.
  const fresh = useRef<Two | null>(null);
  fresh.current = null;
  const latest = useRef({ options, given });
  latest.current = { options, given };
  const now = (): Two => fresh.current ?? hold.read(latest.current.given);

  const onCommit = (commit: Commit<Two>): void => {
    const { options: o } = latest.current;
    if (o.value === undefined) setOwn(commit.value);
    fresh.current = commit.value;
    const answer: unknown = o.onCommit(commit);
    // What the application refused has not moved.
    if (answer === false && o.value !== undefined) fresh.current = commit.from;
    return answer as void;
  };
  const events: ValueEvents<Two> = {
    onInput: (at, gesture) => latest.current.options.onInput?.(at, gesture),
    onCommit,
    onCancel: (from, gesture) => latest.current.options.onCancel?.(from, gesture),
  };
  const ends = useGestureEnds<Two>({
    label: options.label,
    get value() {
      return now();
    },
    given,
    hold,
    events,
    ended: () => redraw((n) => n + 1),
  });

  // Who is joined, and their latest ways, kept for the life of the part.
  const joined = useRef(new Map<string, Pick<ValueInside, 'settle' | 'dragged'>>());
  const tools = useMemo(() => {
    /** Ends what the others have in hand; true when there was something. */
    const settleOthers = (who: string): boolean => {
      let any = false;
      for (const [name, v] of joined.current) if (name !== who && v.settle() !== undefined) any = true;
      return any;
    };
    // Whose gesture is in hand: another's is ended before one of `who` is heard.
    let owner = '';
    let drawing = false;
    return {
      settleOthers,
      take(who: string, gesture: string): void {
        if (owner !== who) settleOthers(who);
        owner = who;
        ends.finish(gesture);
      },
      /** Drawing one number may draw the other, whose own drawing comes back here: once is enough. */
      draw(two: Two): void {
        if (drawing) return;
        drawing = true;
        latest.current.options.draw?.(two);
        drawing = false;
      },
    };
  }, []);

  return {
    value,
    base: ends.begun() ?? value,
    ends,
    set(two, label, all = false) {
      tools.settleOthers('');
      const from = now();
      if (all || !sameData(two, from)) ends.commit({ value: two, from, gesture: nextGesture('reset'), label });
    },
    one(who, { label, pick, spread, resetLabel }) {
      const at = (n: number): Two => spread(n, ends.begun() ?? now());
      return {
        onInput: (n, gesture) => {
          tools.take(who, gesture);
          ends.input(at(n), gesture);
        },
        onCommit: (commit) => {
          tools.take(who, commit.gesture);
          const from = ends.begun() ?? now();
          const two = spread(commit.value, from);
          const result = ends.commit({ value: two, from, gesture: commit.gesture, label: commit.label === label ? latest.current.options.label : resetLabel });
          if (result !== false) latest.current.options.told?.(two, from, who);
          return result as void;
        },
        onCancel: (_from, gesture) => {
          const began = ends.begun();
          ends.cancel(latest.current.given, gesture);
          // An application that drew its inputs has them until it draws again.
          if (began) fresh.current = began;
        },
        core: {
          before: () => (tools.settleOthers(who) ? pick(now()) : undefined),
          busy: () => [...joined.current].some(([name, v]) => name !== who && v.dragged()),
          draw: (n) => tools.draw(at(n)),
        },
        join: (v) => void joined.current.set(who, v),
      };
    },
  };
}
