'use client';
// What a history says of the undo it gives for one step (what `push` and `record` answer with), to the toast that offers
// it: the toast goes once its act is undone some other way, and says why it cannot undo it yet. A consumer's own undo is
// not known here, and needs not be.

export type StepNews = {
  /** Whether the step is still done, whatever stands over it. */
  done(): boolean;
  /** Calls `heard` when the step is undone, by whatever undoes it. Returns the way to stop. */
  undone(heard: () => void): () => void;
};

export const newsOf = new WeakMap<() => unknown, StepNews>();
