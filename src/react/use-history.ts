'use client';
// An undo stack made of commits, for a consumer that has no history of its own: one step a gesture, each named by
// what changed. A commit becomes a step whose undo puts `from` back and whose redo puts `value`; commits of the
// same gesture join into one step. With `keys`, ⌘ Z and ⇧ ⌘ Z (Ctrl Z, Ctrl ⇧ Z and Ctrl Y elsewhere) undo and
// redo, and a screen reader hears "Undo Glow". A consumer with commands or collaboration keeps its own history.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { announce } from './announce.ts';
import { isComposed } from './composed.ts';
import { textUndoOf } from './fields.ts';
import { coveredSince, hearKeys, nextTurn } from './layers.ts';
import { isHushed } from './quiet-keys.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { useMessages } from './messages-provider.ts';
import type { Commit } from './types.ts';
import { newsOf, steps } from './undo-step.ts';
import { useLatest } from './use-pointer-drag.ts';

export type Step = { label: string; undo(): void; redo(): void; gesture?: string };

/**
 * Undoes one step, that very one, and says whether it did. False, with nothing changed, while other steps are done over
 * it, and once it has been undone some other way or is no longer kept. For a toast's Undo: `history.undo` would undo
 * whatever came last.
 *
 * What a server has to hear goes in the step's own `undo` and `redo`: ⌘ Z runs them after a later change too, and once the
 * toast has left. Where the act changed the very value that is typed over, ⌘ Z gives the act's value back, and the older
 * one is out of reach.
 */
export type UndoStep = () => boolean;

export type History = {
  /** Adds a step after the current one and drops every step after it. A step of the last step's gesture joins it. Gives
   *  back the undo of this step alone. */
  push(step: Step): UndoStep;
  /** A step made from a commit: undo applies from, redo applies value; labelled by the commit. Gives back the undo of
   *  this step alone. */
  record<T>(commit: Commit<T>, apply: (value: T) => void): UndoStep;
  undo(): Step | null;
  redo(): Step | null;
  canUndo: boolean;
  canRedo: boolean;
  /** "Glow": for the button's tooltip, "Undo Glow". */
  undoLabel: string | null;
  redoLabel: string | null;
  steps: readonly Step[];
  /** How many steps are done: steps before it can be undone, steps from it on can be redone. */
  index: number;
  clear(): void;
};

export type HistoryOptions = {
  /** The most steps kept; the oldest are dropped. Default 100. */
  limit?: number;
  /** Bind the undo keys: on the whole document (true) or while focus is inside the element. In a modal layer (a Dialog, a
   *  modal Sheet) the document's take back what was done since it opened, and nothing that waits under it. */
  keys?: boolean | RefObject<HTMLElement | null>;
};

type Store = { steps: readonly Step[]; index: number; applying: boolean };
/** When a step was done, as nextTurn counts. */
const doneAt = new WeakMap<Step, number>();

/** What an undo given out stands for: its step now (a commit of the same gesture moves it on), and who waits to hear
 *  that it is undone (true), or that nothing is done over it any more (false). */
type Mark = { step: Step; heard: Set<(undone: boolean) => void> };

export function useHistory(options: HistoryOptions = {}): History {
  const messages = useMessages();
  const { keys } = options;
  const latest = useLatest({ limit: options.limit ?? 100, messages, keys });
  const store = useRef<Store>({ steps: [], index: 0, applying: false });
  // Drawn again once a push, an undo, a redo or a clear: at the rate of commits, never of moves.
  const [, setVersion] = useState(0);

  const act = useMemo(() => {
    const changed = (): void => setVersion((v) => v + 1);
    const where = (): Document | undefined => {
      const k = latest.current.keys;
      return typeof k === 'object' && k?.current ? k.current.ownerDocument : undefined;
    };

    const marks = new WeakMap<Step, Mark>();
    const undoOf = (mark: Mark): UndoStep => {
      const undoIt = (): boolean => {
        const now = store.current;
        if (now.applying || now.steps[now.index - 1] !== mark.step) return false;
        undo();
        return true;
      };
      newsOf.set(undoIt, {
        covered: () => store.current.steps.slice(0, Math.max(0, store.current.index - 1)).includes(mark.step),
        watch: (heard) => {
          mark.heard.add(heard);
          return () => void mark.heard.delete(heard);
        },
      });
      return undoIt;
    };

    const push = (step: Step): UndoStep => {
      const now = store.current;
      // An undo or a redo whose apply commits again must not record that commit: it would drop the redo steps.
      if (now.applying) return () => false;
      const kept = now.steps.slice(0, now.index);
      const last = kept.at(-1);
      let mark: Mark = { step, heard: new Set() };
      if (last && step.gesture !== undefined && last.gesture === step.gesture) {
        // One gesture, one step: the first undo (its first from), the latest redo (its last value).
        mark = marks.get(last) ?? mark;
        mark.step = { label: step.label, gesture: step.gesture, undo: last.undo, redo: step.redo };
        kept.pop();
      }
      kept.push(mark.step);
      marks.set(mark.step, mark);
      doneAt.set(mark.step, nextTurn());
      const over = kept.length - Math.max(1, latest.current.limit);
      now.steps = over > 0 ? kept.slice(over) : kept;
      now.index = now.steps.length;
      steps.done += 1;
      changed();
      return undoOf(mark);
    };

    const run = (step: Step, how: 'undo' | 'redo'): void => {
      const now = store.current;
      now.applying = true;
      try {
        step[how]();
      } finally {
        now.applying = false;
      }
      const words = latest.current.messages[how](step.label);
      announce(words, where());
      if (how === 'undo') {
        const under = now.steps[now.index - 1];
        for (const heard of [...(marks.get(step)?.heard ?? [])]) heard(true);
        for (const heard of [...((under && marks.get(under)?.heard) ?? [])]) heard(false);
      } else steps.done += 1;
      changed();
    };

    const undo = (): Step | null => {
      const now = store.current;
      const step = now.steps[now.index - 1];
      if (!step) return null;
      now.index -= 1;
      run(step, 'undo');
      return step;
    };

    return {
      push,
      record<T>(commit: Commit<T>, apply: (value: T) => void): UndoStep {
        return push({ label: commit.label, gesture: commit.gesture, undo: () => apply(commit.from), redo: () => apply(commit.value) });
      },
      undo,
      redo(): Step | null {
        const now = store.current;
        const step = now.steps[now.index];
        if (!step) return null;
        now.index += 1;
        run(step, 'redo');
        return step;
      },
      clear(): void {
        const now = store.current;
        if (now.steps.length === 0) return;
        now.steps = [];
        now.index = 0;
        changed();
      },
    };
  }, [latest]);

  useEffect(() => {
    if (!keys) return;
    const target: HTMLElement | Document | null = keys === true ? (typeof document === 'undefined' ? null : document) : keys.current;
    if (!target) return;
    const doc = 'documentElement' in target ? target : target.ownerDocument;
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || isComposed(event)) return;
      const platform = keyboardOf(doc);
      const undo = matchKeys(event, '⌘ Z', platform);
      const redo = !undo && (matchKeys(event, '⇧ ⌘ Z', platform) || (platform !== 'mac' && matchKeys(event, '⌘ Y', platform)));
      if (!undo && !redo) return;
      // Editable text keeps its own undo, unless it is a POP UI field with nothing uncommitted.
      if (textUndoOf(event.target instanceof Element ? event.target : null) === 'own') return;
      // Under a surface with keys of its own (useQuietKeys) the document's are deaf.
      if (keys === true && isHushed(doc, undo ? '⌘ Z' : '⇧ ⌘ Z')) return;
      const now = store.current;
      const step = now.steps[undo ? now.index - 1 : now.index];
      // Nothing to undo or redo, or only what waits under a layer: the key goes on.
      if (!step || (keys === true && doneAt.get(step)! < coveredSince(doc))) return;
      event.preventDefault();
      if (undo) act.undo();
      else act.redo();
    };
    if (keys === true) return hearKeys(doc, onKey);
    target.addEventListener('keydown', onKey as EventListener);
    return () => target.removeEventListener('keydown', onKey as EventListener);
  }, [keys, act]);

  const now = store.current;
  return {
    ...act,
    canUndo: now.index > 0,
    canRedo: now.index < now.steps.length,
    undoLabel: now.steps[now.index - 1]?.label ?? null,
    redoLabel: now.steps[now.index]?.label ?? null,
    steps: now.steps,
    index: now.index,
  };
}
