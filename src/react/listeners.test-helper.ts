// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): the listeners really
// attached to the window and the document, by type. A removal of a listener that was never added changes nothing, so
// a leak of one type can never hide behind extra removals of another.
import { dom } from './dom.test-helper.ts';
import { createElement, useRef, type JSX } from 'react';
import { useTouchScope } from './density.ts';

type Entry = { target: EventTarget; type: string; listener: unknown; capture: boolean };

const captureOf = (options: unknown): boolean => (typeof options === 'boolean' ? options : Boolean((options as { capture?: boolean } | undefined)?.capture));

export function attachedListeners(): { byType(): Record<string, number>; stop(): void } {
  const live: Entry[] = [];
  const targets = [dom, dom.document] as unknown as EventTarget[];
  const kept = targets.map((target) => ({ target, add: target.addEventListener, remove: target.removeEventListener }));
  for (const { target, add, remove } of kept) {
    target.addEventListener = function (this: EventTarget, ...args: Parameters<EventTarget['addEventListener']>) {
      const [type, listener, options] = args;
      const capture = captureOf(options);
      if (listener && !live.some((e) => e.target === target && e.type === type && e.listener === listener && e.capture === capture)) live.push({ target, type, listener, capture });
      return add.apply(this, args);
    } as EventTarget['addEventListener'];
    target.removeEventListener = function (this: EventTarget, ...args: Parameters<EventTarget['removeEventListener']>) {
      const [type, listener, options] = args;
      const capture = captureOf(options);
      const at = live.findIndex((e) => e.target === target && e.type === type && e.listener === listener && e.capture === capture);
      if (at >= 0) live.splice(at, 1);
      return remove.apply(this, args);
    } as EventTarget['removeEventListener'];
  }
  return {
    byType: () => {
      const out: Record<string, number> = {};
      for (const e of live) out[`${e.target === dom ? 'window' : 'document'} ${e.type}`] = (out[`${e.target === dom ? 'window' : 'document'} ${e.type}`] ?? 0) + 1;
      return out;
    },
    stop: () => {
      for (const { target, add, remove } of kept) {
        target.addEventListener = add;
        target.removeEventListener = remove;
      }
    },
  };
}

/** A part that only watches the density scope: mounted before counting, it holds the one shared watch open. */
export function TouchProbe(): JSX.Element {
  const el = useRef<HTMLSpanElement | null>(null);
  useTouchScope(() => el.current);
  return createElement('span', { ref: el });
}
