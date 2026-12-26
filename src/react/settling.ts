'use client';
// Rows let go. A list whose rows are carried is drawn in its new order the moment a drop is answered: from then on every
// row stands, and is read, in its new place. What a person sees is each on its way there from where it stood, the held
// ones over the rest, in --pu-duration-fast and by transforms alone. So nothing has to wait for it: the next carry, a
// key, or another order ends it, everything in its place at once. What the keys move, an undo or somebody else is there
// at once, as ever; with less motion asked for the time is 0, and so is a drop.
// A row on its way says data-settling ("held" where it was carried): the stylesheet draws the held ones over the rest,
// and lights none of them for passing under a pointer that stands still.
import { useRef, type RefObject } from 'react';
import { durationOf } from './leaving.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** As long as an answer to a drop is waited for: the longest a commit is held (HOLD_MOST, commit-hold.ts). */
const ANSWER_MS = 400;

export type Settling = {
  /** Before anyone is told of a drop: where every row stands now. `held`: by its id, whether a row was carried. */
  drop(held: (id: string) => boolean): void;
  /** `say`, at once, with what a pointer is over (null: it has left); or, while rows go by under one that may stand
   *  still, when all of them stand, with what of the list is under it then. The last word is the one said. */
  tell(over: { target: EventTarget; clientX: number; clientY: number } | null, say: (target: Element | null) => void): void;
  /** Nothing is on its way any more. */
  stop(): void;
};

/** What is seen of a list, from the top of the window: the window's height, within every box round it that cuts its own. */
function seenOf(list: HTMLElement): { top: number; bottom: number } {
  const { defaultView: view, body } = list.ownerDocument;
  let [top, bottom] = [0, view!.innerHeight];
  for (let at: HTMLElement | null = list; at && at !== body; at = at.parentElement) {
    if (!/auto|scroll|hidden|clip/.test(view!.getComputedStyle(at).overflowY)) continue;
    const box = at.getBoundingClientRect();
    [top, bottom] = [Math.max(top, box.top), Math.min(bottom, box.bottom)];
  }
  return { top, bottom };
}

/** `rows`: a selector of what stands one under another in the list, each with its id in `data-id` (one with none, a
 *  heading, is known by its element). */
export function useSettling(list: RefObject<HTMLElement | null>, rows: string): Settling {
  const stood = useRef<{ places: Map<unknown, { top: number; translate: string }>; held(id: string): boolean; until: number } | null>(null);
  const going = useRef<{ row: HTMLElement; top: number; run: Animation }[]>([]);
  const waits = useRef<(() => void) | null>(null);
  const all = (): HTMLElement[] => Array.from(list.current?.querySelectorAll<HTMLElement>(rows) ?? []);
  const keyOf = (row: HTMLElement): unknown => row.dataset.id ?? row;
  const stop = (): void => {
    stood.current = null;
    for (const { row, run } of going.current) {
      run.cancel();
      row.removeAttribute('data-settling');
    }
    going.current = [];
    const say = waits.current;
    waits.current = null;
    say?.();
  };
  // Its place as laid out (offsetTop): no transform counts, its own or one round the list.
  useBrowserLayoutEffect(() => {
    if (going.current.some(({ row, top }) => row.offsetTop !== top)) stop();
    const was = stood.current;
    const el = list.current;
    if (!was || !el) return;
    const moved = all().flatMap((row) => {
      const from = was.places.get(keyOf(row));
      return from && from.top !== row.offsetTop ? [{ row, top: row.offsetTop, from }] : [];
    });
    const late = performance.now() > was.until;
    if (!moved.length && !late) {
      // Not answered yet: the next drawing may be the answer. What was carried stands in its old place until then, not beside it.
      for (const place of was.places.values()) place.translate = 'none';
      return;
    }
    stood.current = null;
    const duration = durationOf(el, '--pu-duration-fast');
    if (late || !(duration > 0) || typeof el.animate !== 'function') return;
    const view = el.ownerDocument.defaultView!;
    const easing = view.getComputedStyle(el).getPropertyValue('--pu-ease-out').trim() || 'ease-out';
    const seen = seenOf(el);
    going.current = moved.flatMap(({ row, top, from }) => {
      // From no farther than the window is tall: what was carried across a long list is seen coming in, not flying by.
      const by = Math.max(-view.innerHeight, Math.min(view.innerHeight, from.top - top));
      // What nobody sees on any part of its way is there at once.
      const box = row.getBoundingClientRect();
      return Math.max(box.bottom, box.bottom + by) < seen.top || Math.min(box.top, box.top + by) > seen.bottom ? [] : [{ row, top, by, from }];
    }).map(({ row, top, by, from }) => {
      row.setAttribute('data-settling', was.held(row.dataset.id ?? '') ? 'held' : '');
      return { row, top, run: row.animate([{ transform: `translateY(${by}px)`, translate: from.translate }, { transform: 'none', translate: 'none' }], { duration, easing }) };
    });
    if (going.current[0]) going.current[0].run.onfinish = stop;
  });
  return {
    drop(held) {
      stop();
      const seen = list.current && seenOf(list.current);
      const places = new Map(
        all().map((row) => {
          // Beside its place is what was carried, and what makes room for it. Of what nobody sees it is not asked: in a
          // long list that is nearly every row.
          const box = row.getBoundingClientRect();
          const asked = held(row.dataset.id ?? '') || (box.bottom >= seen!.top && box.top <= seen!.bottom);
          return [keyOf(row), { top: row.offsetTop, translate: (asked && getComputedStyle(row).translate) || 'none' }];
        }),
      );
      stood.current = { places, held, until: performance.now() + ANSWER_MS };
    },
    tell(over, say) {
      const target = (over?.target ?? null) as Element | null;
      if (!going.current.length) {
        say(target);
        return;
      }
      const [x, y] = [over?.clientX ?? 0, over?.clientY ?? 0];
      waits.current = () => {
        const el = list.current;
        const there = target && (el?.getRootNode() as Partial<Document> | undefined)?.elementFromPoint?.(x, y);
        say(!there ? target : el!.contains(there) ? there : null);
      };
    },
    stop,
  };
}
