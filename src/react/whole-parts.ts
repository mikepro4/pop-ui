'use client';
// A control that changes one part of a value held as a whole (whole-value.ts): what it tells of its part is told of the
// whole, put together from where the gesture began. What the application answered goes back to the control. `called`: what the
// commit is called, of what the control calls it.
import type { Commit, ValueEvents } from './types.ts';
import type { Whole } from './whole-value.ts';

export const eventsOf = <T, V>(run: Whole<T>, put: (from: T, value: V) => T, called = (label: string): string => label): Required<ValueEvents<V>> => ({
  onInput(value, gesture) {
    const from = run.take(gesture);
    if (from !== null) run.input(put(from, value), gesture);
  },
  onCommit(c: Commit<V>) {
    const from = run.take(c.gesture);
    return (from === null ? false : run.commit(put(from, c.value), c.gesture, called(c.label))) as void;
  },
  onCancel: (_, gesture) => run.cancel(gesture),
});
