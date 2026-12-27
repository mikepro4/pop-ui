'use client';
// A row that comes over a field and goes again (what a message takes along), in a box that stands on its foot. The box opens
// by as much as the row takes, in --pu-duration-open, and closes after it: its top edge moves, and with it whatever the page
// has over it, while the field and all that is under it stay where they are. The row is in the page at once, whole, and
// unfolds from the edge as that rises. With less motion asked for the time is 0, and both are there at once.
import { useRef, type RefObject } from 'react';
import { watchSize } from './float.ts';
import { durationOf } from './leaving.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** The room a row takes over the field: its own height, what it keeps under itself, and the box's gap, that comes with it. */
type Room = { tall: number; keeps: number; gap: number };
const NONE: Room = { tall: 0, keeps: 0, gap: 0 };
const all = ({ tall, keeps, gap }: Room): number => tall + keeps + gap;
const px = (length: string): number => Number.parseFloat(length) || 0;

function roomOf(row: HTMLElement | null): Room {
  const tall = row?.offsetHeight;
  if (!row || !tall) return NONE;
  const { defaultView: view } = row.ownerDocument;
  return { tall, keeps: px(view!.getComputedStyle(row).marginBlockEnd), gap: px(view!.getComputedStyle(row.parentElement!).rowGap) };
}

/** What stands a little out of the row and is not cut as it opens: the ring of a button in it. */
const ROUND = '-4px -8px';

/**
 * `row` stands right over `field`, both in one box that is a grid. `holds`: what is in the row, by a key of its own; '' for
 * nothing, and there is no row. `folded`: the box is drawn without the row, whatever that holds.
 */
export function useOpeningRow(row: RefObject<HTMLElement | null>, field: RefObject<HTMLElement | null>, holds: string, folded: boolean): void {
  const there = holds !== '';
  /** The room the row took as it was last laid out; NaN until that is known. */
  const room = useRef(there ? NaN : 0);
  const drawn = useRef({ holds, folded });
  const way = useRef<{ by: number; runs: readonly Animation[] } | null>(null);
  // Told once the page is laid out: in a narrower box the same things take more lines.
  useBrowserLayoutEffect(
    () =>
      watchSize([row.current], () => {
        if (!way.current) room.current = all(roomOf(row.current));
      }),
    [there],
  );
  useBrowserLayoutEffect(() => {
    const was = drawn.current;
    if (was.holds === holds && was.folded === folded) return;
    drawn.current = { holds, folded };
    // Another thing comes, or one goes, while the box is still on its way: on from where it is.
    const { by: far, runs } = way.current ?? { by: 0, runs: [] };
    const seen = room.current - far * (1 - (runs[0]?.effect?.getComputedTiming().progress ?? 1));
    for (const run of runs) run.cancel();
    way.current = null;
    room.current = there ? NaN : 0;
    const el = field.current;
    const box = el?.parentElement;
    // (As the box folds or unfolds, all of it does.)
    if (was.folded || folded || !el || !box || Number.isNaN(seen) || typeof box.animate !== 'function') return;
    const duration = durationOf(box, '--pu-duration-open');
    if (!(duration > 0)) return;
    const now = roomOf(row.current);
    room.current = all(now);
    const by = all(now) - seen;
    if (Math.abs(by) < 1) return;
    const timing = { duration, easing: box.ownerDocument.defaultView!.getComputedStyle(box).getPropertyValue('--pu-ease-out').trim() || 'ease-out' };
    const sent: Animation[] = [];
    // First its own height; what is more than that is the gap, which the field takes.
    const own = Math.min(by, now.tall + now.keeps);
    if (own > 0) sent.push(row.current!.animate({ marginBlockEnd: [`${now.keeps - own}px`, `${now.keeps}px`], clipPath: [`inset(${ROUND} ${own}px)`, `inset(${ROUND})`] }, timing));
    const rest = by - Math.max(0, own);
    if (rest) sent.push(el.animate({ marginBlockStart: [`${-rest}px`, '0px'] }, timing));
    way.current = { by, runs: sent };
    sent[0]!.onfinish = () => {
      way.current = null;
      room.current = all(roomOf(row.current));
    };
  }, [holds, folded]);
}
