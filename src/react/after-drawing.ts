'use client';
// Where things stand, read once a drawing is done. An effect that reads it has the browser lay the whole page out in
// the middle of the drawing, and again for whatever is written after it, by the same part or by another. Here the
// readings wait for all that is being drawn and are made together, before the paint: one layout serves them all, and it
// is the one that is painted.
import { flushSync } from 'react-dom';

/** Only reads, and gives back what is to be written or set for it, if anything. */
export type Reading = () => (() => void) | undefined;

const due = new Map<object, Reading>();

/** Reads as soon as all that is being drawn stands, before it is painted: the last asked for by the same `who`. */
export function afterDrawing(who: object, read: Reading): void {
  if (!due.size)
    queueMicrotask(() => {
      const all = [...due.values()];
      due.clear();
      const say = all.flatMap((one) => one() ?? []);
      if (say.length) flushSync(() => say.forEach((one) => one()));
    });
  due.set(who, read);
}
