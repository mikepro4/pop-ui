'use client';
// An undo stack made of commits, for a consumer that has no history of its own: one step a gesture, each named by
// what changed. A commit becomes a step whose undo puts `from` back and whose redo puts `value`; commits of the
// same gesture join into one step. With `keys`, ⌘ Z and ⇧ ⌘ Z (Ctrl Z, Ctrl ⇧ Z and Ctrl Y elsewhere) undo and
// redo, and a screen reader hears "Undo Glow". A consumer with commands or collaboration keeps its own history.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { announce } from './announce.ts';
import { textUndoOf } from './fields.ts';
import { matchKeys, platformOf } from './match-keys.ts';
import { useMessages } from './messages-provider.ts';
import type { Commit } from './types.ts';
import { useLatest } from './use-pointer-drag.ts';

export type Step = { label: string; undo(): void; redo(): void; gesture?: string };

export type History = {
  /** Adds a step after the current one and drops every step after it. A step of the last step's gesture joins it. */
  push(step: Step): void;
  /** A step made from a commit: undo applies from, redo applies value; labelled by the commit. */
  record<T>(commit: Commit<T>, apply: (value: T) => void): void;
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
  /** Bind the undo keys: on the whole document (true) or while focus is inside the element. */
  keys?: boolean | RefObject<HTMLElement | null>;
};

type Store = { steps: readonly Step[]; index: number; applying: boolean };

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

    const push = (step: Step): void => {
      const now = store.current;
      // An undo or a redo whose apply commits again must not record that commit: it would drop the redo steps.
      if (now.applying) return;
      const kept = now.steps.slice(0, now.index);
      const last = kept.at(-1);
      if (last && step.gesture !== undefined && last.gesture === step.gesture) {
        // One gesture, one step: the first undo (its first from), the latest redo (its last value).
        kept[kept.length - 1] = { label: step.label, gesture: step.gesture, undo: last.undo, redo: step.redo };
      } else {
        kept.push(step);
      }
      const over = kept.length - Math.max(1, latest.current.limit);
      now.steps = over > 0 ? kept.slice(over) : kept;
      now.index = now.steps.length;
      changed();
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
      changed();
    };

    return {
      push,
      record<T>(commit: Commit<T>, apply: (value: T) => void): void {
        push({ label: commit.label, gesture: commit.gesture, undo: () => apply(commit.from), redo: () => apply(commit.value) });
      },
      undo(): Step | null {
        const now = store.current;
        const step = now.steps[now.index - 1];
        if (!step) return null;
        now.index -= 1;
        run(step, 'undo');
        return step;
      },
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
      if (event.defaultPrevented || event.isComposing) return;
      const platform = platformOf(doc);
      const undo = matchKeys(event, '⌘ Z', platform);
      const redo = !undo && (matchKeys(event, '⇧ ⌘ Z', platform) || (platform !== 'mac' && matchKeys(event, '⌘ Y', platform)));
      if (!undo && !redo) return;
      // Editable text keeps its own undo, unless it is a POP UI field with nothing uncommitted.
      if (textUndoOf(event.target instanceof Element ? event.target : null) === 'own') return;
      const now = store.current;
      // Nothing to undo or redo: the key goes on.
      if (undo ? now.index === 0 : now.index >= now.steps.length) return;
      event.preventDefault();
      if (undo) act.undo();
      else act.redo();
    };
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
