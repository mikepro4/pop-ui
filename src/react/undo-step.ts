'use client';
// What a history says of the undo it gives for one step (what `push` and `record` answer with), to the toast that offers
// it: the toast goes once its act is undone some other way, and knows whether it only has to wait for others. A
// consumer's own undo is not known here, and needs not be.

export type StepNews = {
  /** Whether the step is still done, with others done over it. */
  covered(): boolean;
  /** Calls `heard` as the step is undone, by whatever undoes it (true), and as what was done over it is (false). Returns
   *  the way to stop. */
  watch(heard: (undone: boolean) => void): () => void;
};

export const newsOf = new WeakMap<() => unknown, StepNews>();

/** How many steps the histories of the page have done, those done again too: a toast whose undo is waited for knows by it
 *  of a later act. */
export const steps = { done: 0 };
